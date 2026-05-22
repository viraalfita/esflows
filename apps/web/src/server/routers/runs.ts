import { z } from "zod";
import { router, publicProcedure } from "@/lib/trpc/server";
import { db, runs, eq } from "@esflows/db";

function newId() {
  return crypto.randomUUID();
}

export const runsRouter = router({
  listForProject: publicProcedure
    .input(z.object({ projectId: z.string() }))
    .query(async ({ input }) => {
      return db.select().from(runs).where(eq(runs.projectId, input.projectId)).all();
    }),

  get: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const row = await db.select().from(runs).where(eq(runs.id, input.id)).get();
      if (!row) throw new Error("Run not found");
      return row;
    }),

  enqueue: publicProcedure
    .input(
      z.object({
        projectId: z.string(),
        nodeId: z.string(),
        payload: z.discriminatedUnion("nodeKind", [
          z.object({
            nodeKind: z.literal("image-gen"),
            prompt: z.string().min(1),
            model: z.string().optional(),
            // Optional reference image — data URL or https URL. When present,
            // adapter runs image-to-image (Seedream image editing).
            imageUrl: z.string().min(1).optional(),
            aspectRatio: z.string().optional(),
            resolution: z.string().optional(),
          }),
          z.object({
            nodeKind: z.literal("video-gen"),
            prompt: z.string().min(1),
            model: z.string().optional(),
            aspectRatio: z.string().optional(),
            resolution: z.string().optional(),
            duration: z.string().optional(),
          }),
          z.object({
            nodeKind: z.literal("image-to-image"),
            imageUrl: z.string().url(),
            prompt: z.string().min(1),
            model: z.string().optional(),
          }),
        ]),
      })
    )
    .mutation(async ({ input }) => {
      const id = newId();

      // Insert with status="queued" — the worker process polls for these rows
      await db.insert(runs).values({
        id,
        projectId: input.projectId,
        nodeId: input.nodeId,
        status: "queued",
        payload: JSON.stringify(input.payload),
      });

      return { runId: id };
    }),
});
