import { router } from "@/lib/trpc/server";
import { projectsRouter } from "./routers/projects";
import { runsRouter } from "./routers/runs";

export const appRouter = router({
  projects: projectsRouter,
  runs: runsRouter,
});

export type AppRouter = typeof appRouter;
