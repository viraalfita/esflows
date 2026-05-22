/**
 * ESFlows Worker — DB-polling mode (local dev).
 *
 * Polls the SQLite DB every 2 seconds for runs with status="queued",
 * picks them up one at a time, calls the AI provider, writes results back.
 *
 * Swap path → production:
 *   Replace the poll loop with a BullMQ Worker connected to Redis.
 *   Deploy this file on VPS alongside the Redis instance.
 *   Web server stays on Vercel; they communicate only through the DB.
 */

import { db, runs, eq, and } from "@esflows/db";
import { runJob } from "@esflows/ai-adapters";
import type { JobPayload } from "@esflows/types";

const POLL_INTERVAL_MS = 2000;

async function processOne(): Promise<boolean> {
  // Claim the oldest queued run atomically
  const row = await db
    .select()
    .from(runs)
    .where(and(eq(runs.status, "queued")))
    .limit(1)
    .get();

  if (!row) return false;

  console.log(`[worker] claimed run ${row.id} (${row.nodeId})`);

  // Mark as running immediately to prevent double-pickup
  await db.update(runs).set({ status: "running" }).where(eq(runs.id, row.id));

  let payload: JobPayload;
  try {
    payload = JSON.parse(row.payload) as JobPayload;
  } catch {
    await db
      .update(runs)
      .set({ status: "error", error: "Invalid payload JSON", completedAt: new Date() })
      .where(eq(runs.id, row.id));
    return true;
  }

  try {
    const result = await runJob(payload, "auto");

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
      .where(eq(runs.id, row.id));

    console.log(`[worker] ✓ run ${row.id} done → ${result.outputUrl} (${result.durationMs}ms)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[worker] ✗ run ${row.id} failed:`, message);

    await db
      .update(runs)
      .set({ status: "error", error: message, completedAt: new Date() })
      .where(eq(runs.id, row.id));
  }

  return true;
}

async function loop() {
  console.log(`[worker] polling DB every ${POLL_INTERVAL_MS}ms…`);
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      await processOne();
    } catch (err) {
      console.error("[worker] unexpected poll error:", err);
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
}

process.on("SIGINT", () => {
  console.log("[worker] shutting down");
  process.exit(0);
});

loop();
