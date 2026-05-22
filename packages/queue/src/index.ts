/**
 * In-process job queue.
 *
 * API mirrors BullMQ's Queue/Worker so swapping to real BullMQ later is
 * a one-file change: replace this module with bullmq imports, pass a Redis
 * connection, done.
 */

import { EventEmitter } from "events";

export interface Job<T = unknown> {
  id: string;
  name: string;
  data: T;
  attemptsMade: number;
}

type Processor<T, R> = (job: Job<T>) => Promise<R>;

interface QueuedItem<T> {
  job: Job<T>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolve: (v: any) => void;
  reject: (e: unknown) => void;
}

export class Queue<T = unknown> extends EventEmitter {
  readonly name: string;
  private items: QueuedItem<T>[] = [];
  private processor: Processor<T, unknown> | null = null;
  private running = false;
  private counter = 0;

  constructor(name: string) {
    super();
    this.name = name;
  }

  async add(name: string, data: T): Promise<Job<T>> {
    const job: Job<T> = {
      id: `${this.name}-${++this.counter}-${Date.now()}`,
      name,
      data,
      attemptsMade: 0,
    };

    return new Promise((resolve, reject) => {
      this.items.push({ job, resolve, reject });
      this.emit("waiting", job);
      this.drain();
    }) as Promise<Job<T>>;
  }

  process(processor: Processor<T, unknown>) {
    this.processor = processor;
    this.drain();
  }

  private async drain() {
    if (this.running || !this.processor || this.items.length === 0) return;
    this.running = true;

    while (this.items.length > 0) {
      const item = this.items.shift()!;
      const { job, resolve, reject } = item;
      job.attemptsMade++;

      this.emit("active", job);
      try {
        const result = await this.processor(job);
        this.emit("completed", job, result);
        resolve(job);
      } catch (err) {
        this.emit("failed", job, err);
        reject(err);
      }
    }

    this.running = false;
    this.emit("drained");
  }
}

// Singleton queue used across the app (web + worker share this in-process)
let _runQueue: Queue | null = null;

export function getRunQueue(): Queue {
  if (!_runQueue) _runQueue = new Queue("runs");
  return _runQueue;
}
