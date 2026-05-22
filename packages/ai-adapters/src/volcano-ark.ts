import type { JobPayload, JobResult } from "@esflows/types";

// Volcano Ark / BytePlus Seedance video generation adapter.
// Docs: https://docs.byteplus.com/en/docs/ModelArk/1366799  (international)
//       https://www.volcengine.com/docs/82379/1520757         (China region)

const DEFAULT_BASE = "https://ark.ap-southeast.bytepluses.com/api/v3";

// BytePlus International (ap-southeast) uses `dreamina-*` / `seedream-*` IDs;
// Volcengine China uses `doubao-*`. Keep these aligned with ARK_BASE_URL.
const DEFAULT_MODELS: Record<string, string> = {
  "video-gen": "dreamina-seedance-2-0-fast-260128",
  "image-to-image": "dreamina-seedance-2-0-fast-260128",
  "image-gen": "seedream-4-5-251128",
};

interface ArkTaskCreateResponse {
  id: string;
}

interface ArkTaskStatusResponse {
  id: string;
  model: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  content?: { video_url?: string };
  error?: { code?: string; message?: string };
  created_at?: number;
  updated_at?: number;
}

type ArkContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

async function createTask(
  model: string,
  content: ArkContentPart[],
  token: string,
  base: string
): Promise<string> {
  const res = await fetch(`${base}/contents/generations/tasks`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, content }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ark create task failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as ArkTaskCreateResponse;
  if (!data.id) throw new Error(`Ark create task returned no id: ${JSON.stringify(data)}`);
  return data.id;
}

async function pollTask(
  taskId: string,
  token: string,
  base: string
): Promise<ArkTaskStatusResponse> {
  const maxAttempts = 180; // 6 min @ 2s intervals — video gen can be slow
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(`${base}/contents/generations/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ark poll failed: ${res.status} ${text}`);
    }

    const task = (await res.json()) as ArkTaskStatusResponse;

    if (task.status === "succeeded") return task;
    if (task.status === "failed" || task.status === "cancelled") {
      const msg = task.error?.message ?? `task ${task.status}`;
      throw new Error(`Ark task ${task.status}: ${msg}`);
    }

    await new Promise((r) => setTimeout(r, 2000));
  }

  throw new Error("Ark task timed out after 6 minutes");
}

interface ArkImageResponse {
  created?: number;
  data?: Array<{ url?: string; b64_json?: string }>;
}

// Convert ratio + resolution (e.g. "16:9" + "1K") into a WxH size string for
// Seedream. Seedream 4.5 requires a minimum of ~3.69M total pixels, so this
// function will scale the result up if the user's choice falls below that.
function sizeFromRatio(ratio: string | undefined, resolution: string | undefined): string {
  const SEEDREAM_MIN_PIXELS = 3_686_400; // ~1920×1920
  const SEEDREAM_MAX_PIXELS = 16_777_216; // ~4096×4096
  const baseMap: Record<string, number> = { "1K": 1024, "2K": 2048, "4K": 4096 };
  const base = baseMap[resolution ?? "2K"] ?? 2048;
  const ratioMap: Record<string, [number, number]> = {
    "16:9": [16, 9],
    "9:16": [9, 16],
    "1:1": [1, 1],
    "4:3": [4, 3],
    "3:4": [3, 4],
  };
  const r = ratioMap[ratio ?? "1:1"] ?? [1, 1];
  const [rw, rh] = r;
  const max = Math.max(rw, rh);
  let width = Math.round((base * rw) / max);
  let height = Math.round((base * rh) / max);

  // Clamp into Seedream's accepted pixel range.
  const pixels = width * height;
  let scale = 1;
  if (pixels < SEEDREAM_MIN_PIXELS) scale = Math.sqrt(SEEDREAM_MIN_PIXELS / pixels);
  else if (pixels > SEEDREAM_MAX_PIXELS) scale = Math.sqrt(SEEDREAM_MAX_PIXELS / pixels);
  if (scale !== 1) {
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  return `${width}x${height}`;
}

async function generateImage(
  model: string,
  prompt: string,
  token: string,
  base: string,
  options: { imageUrl?: string; aspectRatio?: string; resolution?: string } = {}
): Promise<string> {
  // Seedream uses an OpenAI-compatible synchronous endpoint (no task polling).
  // When `image` is supplied, Seedream runs in image-editing / image-to-image mode.
  const size = sizeFromRatio(options.aspectRatio, options.resolution);
  const body: Record<string, unknown> = {
    model,
    prompt,
    size,
    response_format: "url",
    watermark: false,
  };
  // BytePlus Seedream image editing — pass reference image via `image` (single
  // URL or data URL) + `sequential_image_generation: disabled`. Verified
  // working curl example uses this exact shape.
  if (options.imageUrl) {
    body["image"] = options.imageUrl;
    body["sequential_image_generation"] = "disabled";
    const kb = Math.round(options.imageUrl.length / 1024);
    const preview = options.imageUrl.startsWith("data:")
      ? `data URL (~${kb}kb)`
      : options.imageUrl.slice(0, 80);
    console.log(`[ark] image-gen with reference: ${preview} | size=${size}`);
  } else {
    console.log(`[ark] image-gen (text-only) | size=${size}`);
  }

  const res = await fetch(`${base}/images/generations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ark image generation failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as ArkImageResponse;
  const url = data.data?.[0]?.url;
  if (!url) throw new Error(`Ark image gen returned no url: ${JSON.stringify(data)}`);
  return url;
}

export async function runVolcanoArk(payload: JobPayload, token: string): Promise<JobResult> {
  const start = Date.now();
  const base = process.env["ARK_BASE_URL"] ?? DEFAULT_BASE;

  if (payload.nodeKind === "image-gen") {
    const model = payload.model ?? DEFAULT_MODELS["image-gen"]!;
    const outputUrl = await generateImage(model, payload.prompt, token, base, {
      imageUrl: payload.imageUrl,
      aspectRatio: payload.aspectRatio,
      resolution: payload.resolution,
    });
    return {
      outputUrl,
      durationMs: Date.now() - start,
      providerRunId: undefined,
      costUsd: undefined,
    };
  }

  // Seedance accepts size/duration/resolution as inline flags in the prompt
  // string, e.g. "a sunset --ratio 16:9 --duration 5 --resolution 720p".
  function appendSeedanceFlags(
    text: string,
    opts: { aspectRatio?: string; resolution?: string; duration?: string }
  ): string {
    const flags: string[] = [];
    if (opts.aspectRatio) flags.push(`--ratio ${opts.aspectRatio}`);
    if (opts.resolution) flags.push(`--resolution ${opts.resolution}`);
    if (opts.duration) {
      const num = opts.duration.replace(/s$/, "");
      flags.push(`--duration ${num}`);
    }
    return flags.length ? `${text} ${flags.join(" ")}` : text;
  }

  let model: string;
  let content: ArkContentPart[];

  if (payload.nodeKind === "video-gen") {
    model = payload.model ?? DEFAULT_MODELS["video-gen"]!;
    const text = appendSeedanceFlags(payload.prompt, {
      aspectRatio: payload.aspectRatio,
      resolution: payload.resolution,
      duration: payload.duration,
    });
    content = [{ type: "text", text }];
  } else if (payload.nodeKind === "image-to-image") {
    // Seedance I2V actually outputs video, not image — re-using the i2i node shape.
    model = payload.model ?? DEFAULT_MODELS["image-to-image"]!;
    content = [
      { type: "text", text: payload.prompt },
      { type: "image_url", image_url: { url: payload.imageUrl } },
    ];
  } else {
    throw new Error(
      `Volcano Ark adapter does not support nodeKind: ${(payload as { nodeKind: string }).nodeKind}`
    );
  }

  const taskId = await createTask(model, content, token, base);
  const task = await pollTask(taskId, token, base);

  const outputUrl = task.content?.video_url;
  if (!outputUrl) throw new Error(`Ark task succeeded but returned no video_url: ${JSON.stringify(task)}`);

  return {
    outputUrl,
    durationMs: Date.now() - start,
    providerRunId: taskId,
    costUsd: undefined,
  };
}
