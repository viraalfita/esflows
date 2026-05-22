// Instrumentation hook — intentionally empty for local dev.
// The worker runs as a separate process (apps/worker) and polls the DB
// for queued jobs, so no in-process queue is needed here.
export async function register() {}
