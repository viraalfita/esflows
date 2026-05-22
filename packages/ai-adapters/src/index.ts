import type { JobPayload, JobResult } from "@esflows/types";
import { runReplicate } from "./replicate";
import { runVolcanoArk } from "./volcano-ark";

export type Provider = "replicate" | "volcano-ark" | "auto";

function pickProvider(payload: JobPayload): Exclude<Provider, "auto"> {
  const model = (payload as { model?: string }).model;

  // 1. Explicit model id wins — Ark prefixes go to Ark, "owner/name" goes to Replicate.
  if (model) {
    if (
      model.startsWith("doubao-") ||
      model.startsWith("seedance-") ||
      model.startsWith("dreamina-") ||
      model.startsWith("seedream-")
    ) {
      return "volcano-ark";
    }
    if (model.includes("/")) return "replicate";
  }

  // 2. Fall back by token presence.
  if (process.env["ARK_API_KEY"]) return "volcano-ark";
  return "replicate";
}

export async function runJob(
  payload: JobPayload,
  provider: Provider = "auto"
): Promise<JobResult> {
  const resolved = provider === "auto" ? pickProvider(payload) : provider;

  if (resolved === "volcano-ark") {
    const token = process.env["ARK_API_KEY"] ?? process.env["REPLICATE_API_TOKEN"];
    if (!token) throw new Error("ARK_API_KEY is not set");
    return runVolcanoArk(payload, token);
  }

  if (resolved === "replicate") {
    const token = process.env["REPLICATE_API_TOKEN"];
    if (!token) throw new Error("REPLICATE_API_TOKEN is not set");
    return runReplicate(payload, token);
  }

  throw new Error(`Unknown provider: ${resolved}`);
}

export { runReplicate } from "./replicate";
export { runVolcanoArk } from "./volcano-ark";
