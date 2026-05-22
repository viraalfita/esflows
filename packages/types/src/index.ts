// ─── Node kinds ──────────────────────────────────────────────────────────────

export type NodeKind =
  | "prompt"
  | "image-gen"
  | "video-gen"
  | "image-to-image"
  | "output"
  | "upload";

// ─── Port types ───────────────────────────────────────────────────────────────

export type PortType = "text" | "image" | "video" | "any";

export interface PortDef {
  id: string;
  label: string;
  type: PortType;
}

// Node definitions: which inputs/outputs each kind exposes
export const NODE_DEFS: Record<NodeKind, { inputs: PortDef[]; outputs: PortDef[] }> = {
  prompt: {
    inputs: [],
    outputs: [{ id: "text", label: "Text", type: "text" }],
  },
  "image-gen": {
    // Optional image input port for image-to-image (e.g. wiring an Upload here).
    // When nothing is connected, the node runs as plain text-to-image.
    inputs: [{ id: "image", label: "Image", type: "image" }],
    outputs: [{ id: "image", label: "Image", type: "image" }],
  },
  "video-gen": {
    inputs: [],
    outputs: [{ id: "video", label: "Video", type: "video" }],
  },
  "image-to-image": {
    inputs: [
      { id: "image", label: "Image", type: "image" },
      { id: "prompt", label: "Prompt", type: "text" },
    ],
    outputs: [{ id: "image", label: "Image", type: "image" }],
  },
  output: {
    inputs: [{ id: "asset", label: "Asset", type: "any" }],
    outputs: [],
  },
  // Static upload node — just holds a local image. No generate, no Run, no prompt.
  // Its output port lets the user wire it into other nodes later (e.g. for img2img).
  upload: {
    inputs: [],
    outputs: [{ id: "image", label: "Image", type: "image" }],
  },
};

// Selectable models per node kind.
// Replicate models use "owner/name" format.
// Volcano Ark BytePlus International models start with "dreamina-"; Volcengine China uses "doubao-".
export const MODEL_REGISTRY = {
  "image-gen": [
    { id: "seedream-4-5-251128",            label: "Seedream 4.5" },
    { id: "black-forest-labs/flux-schnell", label: "Flux Schnell (Replicate)" },
    { id: "black-forest-labs/flux-dev",     label: "Flux Dev (Replicate)" },
    { id: "stability-ai/sdxl",              label: "SDXL (Replicate)" },
  ],
  "video-gen": [
    { id: "dreamina-seedance-2-0-fast-260128", label: "Seedance 2.0 Fast" },
    { id: "dreamina-seedance-2-0-260128",      label: "Seedance 2.0" },
    { id: "minimax/video-01",                  label: "MiniMax Video 01 (Replicate)" },
    { id: "luma/dream-machine",                label: "Dream Machine (Replicate)" },
  ],
} as const;

// ─── Run status ───────────────────────────────────────────────────────────────

export type RunStatus = "idle" | "queued" | "running" | "done" | "error" | "stale";

// ─── Job payloads ─────────────────────────────────────────────────────────────

export interface ImageGenPayload {
  nodeKind: "image-gen";
  prompt: string;
  model?: string; // replicate model string, e.g. "black-forest-labs/flux-schnell"
  // Optional reference image (data URL or https URL). When present, the adapter
  // runs image-to-image (e.g. Seedream image editing) instead of pure text-to-image.
  imageUrl?: string;
  aspectRatio?: string; // "16:9", "9:16", "1:1", "4:3", "3:4"
  resolution?: string; // "1K", "2K", "4K"
}

export interface VideoGenPayload {
  nodeKind: "video-gen";
  prompt: string;
  model?: string;
  aspectRatio?: string; // "16:9", "9:16", "1:1"
  resolution?: string; // "480p", "720p", "1080p"
  duration?: string; // "4s", "5s", "8s", "12s"
}

export interface ImageToImagePayload {
  nodeKind: "image-to-image";
  imageUrl: string;
  prompt: string;
  model?: string;
}

export type JobPayload = ImageGenPayload | VideoGenPayload | ImageToImagePayload;

// ─── Job result ───────────────────────────────────────────────────────────────

export interface JobResult {
  outputUrl: string;  // local file:// or https:// url
  costUsd?: number;
  durationMs: number;
  providerRunId?: string;
}

// ─── Canvas graph (serialised) ────────────────────────────────────────────────

export interface CanvasNode {
  id: string;
  kind: NodeKind;
  position: { x: number; y: number };
  data: Record<string, unknown>; // kind-specific config (e.g. prompt text, model)
}

export interface CanvasEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
}

export interface CanvasGraph {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}
