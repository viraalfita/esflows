# Generate Request Flow

Dokumen ini menjelaskan bagaimana request generate foto/video mengalir dari UI canvas sampai API provider, plus shape payload di tiap tahap.

## Flow Tingkat Tinggi

```
[ImageGenNode / VideoGenNode]  (apps/web/src/canvas/nodes/)
        │
        │  enqueue.mutate(payload)
        ▼
[tRPC runs.enqueue]            (apps/web/src/server/routers/runs.ts)
        │
        │  INSERT INTO runs (status="queued", payload=JSON)
        ▼
[SQLite: runs table]           (packages/db/src/schema.ts)
        │
        │  worker polls every 2s
        ▼
[Worker]                       (apps/worker/src/index.ts)
        │
        │  runJob(payload, "auto")
        ▼
[Adapter router]               (packages/ai-adapters/src/index.ts)
        │
        ├──► volcano-ark.ts  (Seedream image / Seedance video)
        └──► replicate.ts    (Flux / SDXL / MiniMax)
        │
        │  fetch() ke API provider
        ▼
[Hasil URL → DB → UI polling → preview di node]
```

## Routing Adapter

`pickProvider()` di [packages/ai-adapters/src/index.ts](../packages/ai-adapters/src/index.ts):

1. **Berdasarkan prefix model ID**:
   - `doubao-*`, `seedance-*`, `dreamina-*`, `seedream-*` → Volcano Ark
   - `owner/name` (mengandung `/`) → Replicate
2. **Fallback berdasarkan env**:
   - `ARK_API_KEY` ada → Volcano Ark
   - Else → Replicate

## Payload Types

Definisi di [packages/types/src/index.ts](../packages/types/src/index.ts).

### ImageGenPayload

```ts
{
  nodeKind: "image-gen",
  prompt: string,           // required, min 1 char
  model?: string,           // e.g. "seedream-4-5-251128"
  imageUrl?: string,        // optional reference image (data URL atau HTTPS)
  aspectRatio?: string,     // "16:9" | "9:16" | "1:1" | "4:3" | "3:4"
  resolution?: string,      // "1K" | "2K" | "4K"
}
```

### VideoGenPayload

```ts
{
  nodeKind: "video-gen",
  prompt: string,
  model?: string,           // e.g. "dreamina-seedance-2-0-fast-260128"
  aspectRatio?: string,     // "16:9" | "9:16" | "1:1"
  resolution?: string,      // "480p" | "720p" | "1080p"
  duration?: string,        // "4s" | "5s" | "8s" | "12s"
}
```

## Adapter: Volcano Ark / BytePlus

[packages/ai-adapters/src/volcano-ark.ts](../packages/ai-adapters/src/volcano-ark.ts)

### Base URL & Model IDs

- Base URL (default): `https://ark.ap-southeast.bytepluses.com/api/v3` (BytePlus International)
- Override via env: `ARK_BASE_URL`
- Auth: `Authorization: Bearer ${ARK_API_KEY}`

**Default models:**

| Node Kind | Model ID |
|---|---|
| `image-gen` | `seedream-4-5-251128` |
| `video-gen` | `dreamina-seedance-2-0-fast-260128` |
| `image-to-image` | `dreamina-seedance-2-0-fast-260128` (Seedance I2V → output video) |

> ⚠️ Region: model ID berbeda untuk Volcengine China (`doubao-*`) vs BytePlus International (`dreamina-*` / `seedream-*`). Pastikan model ID match dengan `ARK_BASE_URL`.

### Seedream Image Generation

**Endpoint:** `POST {ARK_BASE_URL}/images/generations`
**Mode:** Synchronous (gak pakai task polling)

**Text-to-image request body:**
```json
{
  "model": "seedream-4-5-251128",
  "prompt": "a cute astronaut cat",
  "size": "2560x1440",
  "response_format": "url",
  "watermark": false
}
```

**Image-to-image request body** (ketika user connect Upload node ke Image Gen):
```json
{
  "model": "seedream-4-5-251128",
  "prompt": "change background to beach",
  "image": "data:image/jpeg;base64,...",
  "sequential_image_generation": "disabled",
  "size": "2560x1440",
  "response_format": "url",
  "watermark": false
}
```

**Response:**
```json
{
  "created": 1715000000,
  "data": [{ "url": "https://ark-content-generation-v2-ap-southeast-1.tos-ap-southeast-1.volces.com/..." }]
}
```

**Size mapping (`sizeFromRatio`):**
- Hitung `width × height` dari `resolution` base × ratio
- Clamp ke range Seedream: minimum **3,686,400 px** (~1920×1920), maximum **16,777,216 px** (~4096×4096)
- Contoh: `1K + 16:9` → 1024×576 (di bawah minimum) → scale-up ke 2560×1440

### Seedance Video Generation

**Endpoint:** `POST {ARK_BASE_URL}/contents/generations/tasks`
**Mode:** Async — create task, poll status tiap 2s (timeout 6 menit)

**Request body — text-to-video:**
```json
{
  "model": "dreamina-seedance-2-0-fast-260128",
  "content": [
    { "type": "text", "text": "sunset over the ocean --ratio 16:9 --resolution 720p --duration 5" }
  ]
}
```

Flag aspect/resolution/duration di-append ke prompt string (konvensi Seedance) — bukan field terpisah.

**Request body — image-to-video (nodeKind: image-to-image):**
```json
{
  "model": "dreamina-seedance-2-0-fast-260128",
  "content": [
    { "type": "text", "text": "make the character walk forward" },
    { "type": "image_url", "image_url": { "url": "https://..." } }
  ]
}
```

**Polling response:**
```json
{
  "id": "task_id",
  "status": "succeeded",
  "content": { "video_url": "https://..." }
}
```

## Adapter: Replicate

[packages/ai-adapters/src/replicate.ts](../packages/ai-adapters/src/replicate.ts)

**Endpoint:** `POST https://api.replicate.com/v1/models/{owner}/{name}/predictions`
**Header:** `Prefer: wait=5` (short-poll: Replicate tahan up to 5s sebelum return)

**Default models:**

| Node Kind | Model |
|---|---|
| `image-gen` | `black-forest-labs/flux-schnell` |
| `video-gen` | `minimax/video-01` |
| `image-to-image` | `black-forest-labs/flux-dev` |

**Body:**
```json
{ "input": { "prompt": "..." } }
```

Untuk `image-to-image`: `{ "input": { "image": "...", "prompt": "..." } }`

**Catatan:** Adapter Replicate **belum** baca field `aspectRatio` / `resolution` / `duration`. Kalau mau dipakai, perlu wire ke `input` sesuai model masing-masing (Replicate model punya schema input berbeda-beda).

## UI → Payload (Frontend)

### ImageGenNode

[apps/web/src/canvas/nodes/ImageGenNode.tsx](../apps/web/src/canvas/nodes/ImageGenNode.tsx)

Pas user klik **Run**:

1. Baca `prompt`, `model`, `aspectRatio`, `resolution` dari node data
2. Deteksi reference image: cari edge dimana `target === node.id && targetHandle === "image"`, ambil `outputUrl` dari source node — kirim sebagai `imageUrl` di payload
3. Panggil `trpc.runs.enqueue.mutate({ projectId, nodeId, payload })`

### VideoGenNode

[apps/web/src/canvas/nodes/VideoGenNode.tsx](../apps/web/src/canvas/nodes/VideoGenNode.tsx)

Sama seperti ImageGenNode tapi tambah field `duration`. Belum ada input port — image-to-video sementara cuma bisa via payload `image-to-image` (yang belum punya UI dedicated).

## tRPC Schema

[apps/web/src/server/routers/runs.ts](../apps/web/src/server/routers/runs.ts)

`runs.enqueue` pakai `z.discriminatedUnion("nodeKind", [...])` untuk validate payload sebelum insert ke DB.

## DB Schema

[packages/db/src/schema.ts](../packages/db/src/schema.ts)

```ts
runs: {
  id: string,                  // UUID
  projectId: string,
  nodeId: string,
  status: "queued" | "running" | "done" | "error",
  payload: string,             // serialized JobPayload JSON
  outputUrl?: string,          // hasil dari adapter
  costUsd?: number,
  durationMs?: number,
  providerRunId?: string,      // task ID dari provider
  error?: string,
  createdAt: Date,
  completedAt?: Date,
}
```

## Polling Result di UI

[apps/web/src/canvas/Canvas.tsx](../apps/web/src/canvas/Canvas.tsx)

`trpc.runs.get` polling tiap 1.5s selama ada node dengan `runStatus="running"` atau `"queued"`.

Pas run `status === "done"`:
- Update source node dengan `outputUrl`
- Cari downstream Output node yang ter-connect → propagate URL ke sana

## Environment Variables

| Variable | Required | Note |
|---|---|---|
| `ARK_API_KEY` | ya (untuk Ark) | API key BytePlus / Volcengine Ark |
| `ARK_BASE_URL` | optional | Default: BytePlus International endpoint |
| `REPLICATE_API_TOKEN` | ya (untuk Replicate) | API key Replicate |
| `DATABASE_URL` | ya | `file:./esflows.db` untuk local SQLite |
| `DEV_USER_ID` | optional | Hardcoded user ID untuk dev mode |

Tempat file: `apps/web/.env.local` (untuk Next.js) dan `apps/worker/.env.local` (untuk worker).

## Cara Add Provider/Model Baru

1. Add model ID ke `MODEL_REGISTRY` di [packages/types/src/index.ts](../packages/types/src/index.ts) (jadi dropdown di UI)
2. Kalau prefix model belum dikenal routing, tambah ke `pickProvider()` di [packages/ai-adapters/src/index.ts](../packages/ai-adapters/src/index.ts)
3. Kalau provider baru, bikin adapter file baru di `packages/ai-adapters/src/`, export `run<ProviderName>()`, wire ke `runJob()`

## Troubleshooting

| Error | Penyebab | Fix |
|---|---|---|
| `InvalidEndpointOrModel.NotFound` | Model ID gak match region atau gak di-grant akses | Cek region (China vs International) + minta admin enable model di console |
| `image size must be at least 3686400 pixels` | Size hasil komputasi terlalu kecil untuk Seedream | Sudah di-handle: auto scale-up. Kalau masih kejadian, cek `sizeFromRatio()` |
| `REPLICATE_API_TOKEN is not set` | Env var hilang | Set di `apps/worker/.env.local` |
| `Ark adapter does not support nodeKind: image-gen` | Routing salah arah | Cek prefix model + `ARK_API_KEY` |
| Image-to-image hasilnya gak influenced reference | Field name salah atau data URL gak diterima | Sekarang pakai `image` + `sequential_image_generation: "disabled"`. Kalau masih kejadian, kemungkinan Seedream butuh HTTPS URL — perlu upload server-side dulu |
