import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

// ─── Projects (saved canvas graphs) ──────────────────────────────────────────

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  // serialized CanvasGraph JSON
  graph: text("graph").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ─── Runs (per-node job executions) ──────────────────────────────────────────

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(),
  status: text("status", {
    enum: ["queued", "running", "done", "error"],
  })
    .notNull()
    .default("queued"),
  // JSON-serialized JobPayload
  payload: text("payload").notNull(),
  // output asset local path or url
  outputUrl: text("output_url"),
  costUsd: real("cost_usd"),
  durationMs: integer("duration_ms"),
  providerRunId: text("provider_run_id"),
  error: text("error"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp" }),
});

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Run = typeof runs.$inferSelect;
export type NewRun = typeof runs.$inferInsert;
