import type { JobPayload, JobResult } from "@esflows/types";

const BASE = "https://api.replicate.com/v1";

// Default models per node kind — can be overridden via node data
const DEFAULT_MODELS: Record<string, string> = {
  "image-gen": "black-forest-labs/flux-schnell",
  "video-gen": "minimax/video-01",
  "image-to-image": "black-forest-labs/flux-dev",
};

interface ReplicatePrediction {
  id: string;
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: string | string[] | null;
  error?: string | null;
  metrics?: { predict_time?: number };
}

async function createPrediction(model: string, input: Record<string, unknown>, token: string): Promise<string> {
  const [owner, name] = model.split("/") as [string, string];
  const res = await fetch(`${BASE}/models/${owner}/${name}/predictions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "wait=5", // short-poll: replicate waits up to 5s before returning
    },
    body: JSON.stringify({ input }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Replicate create prediction failed: ${res.status} ${text}`);
  }

  const prediction = (await res.json()) as ReplicatePrediction;
  return prediction.id;
}

async function pollPrediction(id: string, token: string): Promise<ReplicatePrediction> {
  const maxAttempts = 120; // 2 min @ 1s intervals
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(`${BASE}/predictions/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) throw new Error(`Poll failed: ${res.status}`);

    const prediction = (await res.json()) as ReplicatePrediction;

    if (prediction.status === "succeeded") return prediction;
    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(`Prediction ${prediction.status}: ${prediction.error ?? "unknown"}`);
    }

    await new Promise((r) => setTimeout(r, 1000));
  }

  throw new Error("Replicate prediction timed out after 2 minutes");
}

function extractOutputUrl(output: string | string[] | null | undefined): string {
  if (!output) throw new Error("No output from prediction");
  if (Array.isArray(output)) {
    const first = output[0];
    if (!first) throw new Error("Empty output array");
    return first;
  }
  return output;
}

export async function runReplicate(payload: JobPayload, token: string): Promise<JobResult> {
  const start = Date.now();

  let model: string;
  let input: Record<string, unknown>;

  if (payload.nodeKind === "image-gen") {
    model = payload.model ?? DEFAULT_MODELS["image-gen"]!;
    input = { prompt: payload.prompt };
  } else if (payload.nodeKind === "video-gen") {
    model = payload.model ?? DEFAULT_MODELS["video-gen"]!;
    input = { prompt: payload.prompt };
  } else {
    // image-to-image
    model = payload.model ?? DEFAULT_MODELS["image-to-image"]!;
    input = { image: payload.imageUrl, prompt: payload.prompt };
  }

  const predId = await createPrediction(model, input, token);
  const prediction = await pollPrediction(predId, token);

  const outputUrl = extractOutputUrl(prediction.output);
  const durationMs = Date.now() - start;

  return {
    outputUrl,
    durationMs,
    providerRunId: predId,
    // Replicate doesn't return cost in API; could compute from predict_time * model rate
    costUsd: undefined,
  };
}
