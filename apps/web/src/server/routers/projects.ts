import { z } from "zod";
import { router, publicProcedure } from "@/lib/trpc/server";
import { db, projects, eq } from "@esflows/db";
import type { CanvasGraph } from "@esflows/types";

const DEV_USER_ID = process.env["DEV_USER_ID"] ?? "local-dev-user";

function newId() {
  return crypto.randomUUID();
}

export const projectsRouter = router({
  list: publicProcedure.query(async () => {
    return db
      .select()
      .from(projects)
      .where(eq(projects.userId, DEV_USER_ID))
      .all();
  }),

  get: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const row = db
        .select()
        .from(projects)
        .where(eq(projects.id, input.id))
        .get();
      if (!row) throw new Error("Project not found");
      return row;
    }),

  create: publicProcedure
    .input(z.object({ name: z.string().min(1) }))
    .mutation(async ({ input }) => {
      const id = newId();
      const graph: CanvasGraph = { nodes: [], edges: [] };
      db.insert(projects)
        .values({
          id,
          userId: DEV_USER_ID,
          name: input.name,
          graph: JSON.stringify(graph),
        })
        .run();
      return { id };
    }),

  save: publicProcedure
    .input(
      z.object({
        id: z.string(),
        graph: z.object({
          nodes: z.array(z.any()),
          edges: z.array(z.any()),
        }),
      })
    )
    .mutation(async ({ input }) => {
      db.update(projects)
        .set({
          graph: JSON.stringify(input.graph),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, input.id))
        .run();
      return { ok: true };
    }),

  delete: publicProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      db.delete(projects).where(eq(projects.id, input.id)).run();
      return { ok: true };
    }),
});
