/**
 * Runs inside the Next.js server process (via instrumentation.ts).
 * Shares the same in-process queue singleton as the tRPC routes.
 *
 * Swap path → production:
 *   Replace getRunQueue() with a BullMQ Worker pointing at Redis.
 *   Move this file to apps/worker and deploy on VPS.
 */

import { getRunQueue } from "@esflows/queue";
import { runJob } from "@esflows/ai-adapters";
import { db, runs, eq } from "@esflows/db";
import type { JobPayload } from "@esflows/types";

interface RunJobData {
  runId: string;
  payload: JobPayload;
}

let started = false;

export function startWorker() {
  if (started) return;
  started = true;

  const queue = getRunQueue();

  queue.process(async (job) => {
    const { runId, payload } = job.data as RunJobData;
    console.log(`[worker] processing run ${runId} (${payload.nodeKind})`);

    await db.update(runs).set({ status: "running" }).where(eq(runs.id, runId));

    try {
      const result = await runJob(payload, "replicate");

      await db
        .update(runs)
        .set({
          status: "done",
          outputUrl: result.outputUrl,
          costUsd: result.costUsd ?? null,
          durationMs: result.durationMs,
          providerRunId: result.providerRunId ?? null,
          completedAt: new Date(),
        })
        .where(eq(runs.id, runId));

      console.log(`[worker] run ${runId} done → ${result.outputUrl} (${result.durationMs}ms)`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[worker] run ${runId} failed:`, message);

      await db
        .update(runs)
        .set({ status: "error", error: message, completedAt: new Date() })
        .where(eq(runs.id, runId));
    }
  });

  console.log("[worker] processor registered inside Next.js process");
}
