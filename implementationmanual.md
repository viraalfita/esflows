# ESFlows AI — Implementation Manual

Node-based AI creative canvas. Drop nodes, write a prompt, pick a model, click ▶ — images and videos appear inline. Built on Next.js 15 + React Flow v12 + SQLite + a Bun polling worker.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Project structure](#2-project-structure)
3. [Environment variables](#3-environment-variables)
4. [Running locally](#4-running-locally)
5. [How it works end-to-end](#5-how-it-works-end-to-end)
6. [Canvas and node guide](#6-canvas-and-node-guide)
7. [Code map](#7-code-map)
8. [How to extend](#8-how-to-extend)
9. [Production upgrade path](#9-production-upgrade-path)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| **Bun** | ≥ 1.3.0 | Runtime + package manager. Install: `curl -fsSL https://bun.sh/install \| bash` |
| **Replicate account** | — | Get an API token at replicate.com/account/api-tokens |
| macOS or Linux | — | Windows untested |

No Node.js, no Docker, no Redis required for local development.

After installing Bun, add it to your shell:
```bash
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"
# then reload
source ~/.zshrc   # or ~/.bashrc
```

---

## 2. Project structure

```
esflows/
├── package.json              # Bun workspaces root + concurrently dev script
├── turbo.json                # Turborepo pipeline config
├── tsconfig.base.json        # Shared TypeScript config
├── esflows.db                # SQLite database (created on first run)
│
├── apps/
│   ├── web/                  # Next.js 15 app (canvas UI + tRPC server)
│   │   ├── src/
│   │   │   ├── app/          # Next.js App Router pages + API routes
│   │   │   ├── canvas/       # React Flow canvas, node components, Zustand store
│   │   │   ├── lib/trpc/     # tRPC client setup
│   │   │   └── server/       # tRPC routers (projects, runs)
│   │   └── .env.local        # Web app env vars
│   │
│   └── worker/               # Bun DB-polling worker (calls Replicate)
│       ├── src/index.ts      # Poll loop entry point
│       └── .env.local        # Worker env vars
│
└── packages/
    ├── types/                # Shared TypeScript types (NodeKind, RunStatus, MODEL_REGISTRY)
    ├── db/                   # Drizzle ORM schema + libsql client
    ├── ai-adapters/          # Replicate API adapter (plain fetch)
    └── queue/                # In-process queue stub (unused; kept for BullMQ swap)
```

---

## 3. Environment variables

Both the web app and the worker need these. Create/edit `.env.local` in each `apps/*` folder.

### `apps/web/.env.local`

```env
REPLICATE_API_TOKEN=r8_your_token_here
DATABASE_URL=file:../../esflows.db
STORAGE_DIR=../../storage
DEV_USER_ID=local-dev-user
```

### `apps/worker/.env.local`

```env
REPLICATE_API_TOKEN=r8_your_token_here
DATABASE_URL=file:../../esflows.db
STORAGE_DIR=../../storage
```

`DATABASE_URL` points to the SQLite file at the repo root. Both processes share the same file. When you move to Postgres, replace `file:...` with a `libsql://` or `postgresql://` URL.

---

## 4. Running locally

### Install dependencies (once)

```bash
bun install
```

### Start both processes

**Option A — single command (recommended):**
```bash
bun run dev
```
This uses `concurrently` to start the web server and worker in parallel with color-coded output.

**Option B — separate terminals:**
```bash
# Terminal 1
bun run --cwd apps/web dev
# → http://localhost:3000

# Terminal 2
bun run --cwd apps/worker dev
```

### Open the canvas

Navigate to **http://localhost:3000**.

The database is created automatically on first run (Drizzle push happens via the `db:push` script if needed, but tables are also created lazily by the schema migration).

---

## 5. How it works end-to-end

```
Browser (React Flow canvas)
  │
  │  1. User drops an Image Gen node, types a prompt, clicks ▶
  │
  ▼
Next.js tRPC server  (/api/trpc/runs.enqueue)
  │
  │  2. Inserts a row into the `runs` table with status = "queued"
  │     Returns { runId } immediately — no waiting
  │
  ▼
SQLite  (esflows.db)
  │
  │  3. Worker polls `runs` every 2 seconds
  │     Claims a queued row → sets status = "running"
  │
  ▼
Worker  (apps/worker/src/index.ts)
  │
  │  4. Calls Replicate API (createPrediction → pollPrediction)
  │     Waits up to 2 minutes for the prediction to complete
  │
  ▼
Replicate API  (replicate.com)
  │
  │  5. Returns outputUrl (https://replicate.delivery/…)
  │
  ▼
Worker writes result back to SQLite
  (status = "done", outputUrl = "https://…")
  │
  ▼
Browser polls  (/api/trpc/runs.get every 1.5s)
  │
  │  6. When status = "done", the node border turns green
  │     The image fills the node body
  │     If an Output node is connected downstream, the image propagates there too
```

### Status ring colors

| Color | Meaning |
|---|---|
| Gray border | Idle — not yet run |
| Indigo border | Queued — waiting for worker |
| Blue border | Running — Replicate is processing |
| Green border | Done — output available |
| Red border | Error — check the error message in the node |
| Orange border | Stale — an upstream node's prompt changed; re-run needed |

---

## 6. Canvas and node guide

### Adding nodes

Click the **🖼 Image Gen**, **🎬 Video Gen**, or **📤 Output** buttons in the top bar.

### Image Gen node

- **Model picker** (top-right of node header): choose between Flux Schnell, Flux Dev, or SDXL
- **Prompt** (text area at the bottom of the node): describe what to generate
- **▶ button**: sends the run to the worker
- After completion: image fills the 4:3 thumbnail area; cost and duration shown below

### Video Gen node

Same as Image Gen but uses a 16:9 aspect ratio and MiniMax Video 01 or Dream Machine models. Video generation takes 1–3 minutes.

### Output node

Receives the asset from any connected generation node. Connect by dragging the blue dot on the right of an Image/Video Gen node to the blue dot on the left of an Output node.

### Connecting nodes

Drag from the **right-side blue dot** (source/output) of one node to the **left-side blue dot** (target/input) of another. Connections are thin blue bezier curves.

### Deleting

Hover over any node to reveal the **×** button in its top-right corner. Or select a node and press **Backspace**.

### Saving

Click **Save** in the top bar. The current graph (node positions, prompts, selected models, output URLs) is saved to SQLite and will be restored on next page load.

---

## 7. Code map

### Canvas UI (`apps/web/src/canvas/`)

| File | Purpose |
|---|---|
| `Canvas.tsx` | Root canvas component — React Flow wrapper, polling loop, project bootstrap |
| `store.ts` | Zustand store — all canvas state: nodes, edges, project ID, run statuses |
| `Toolbar.tsx` | Top bar — add node buttons, save button |
| `nodes/BaseNode.tsx` | Shared node shell — header (icon, label, model picker, run button), handles, delete button |
| `nodes/ImageGenNode.tsx` | Image generation node — inline prompt, media thumbnail, Replicate image models |
| `nodes/VideoGenNode.tsx` | Video generation node — inline prompt, video player, Replicate video models |
| `nodes/OutputNode.tsx` | Output viewer node — shows image or video from connected upstream node |

### tRPC API (`apps/web/src/server/`)

| File | Purpose |
|---|---|
| `root.ts` | Combines all routers |
| `routers/projects.ts` | list / get / create / save / delete projects |
| `routers/runs.ts` | enqueue / get / listForProject |

### Worker (`apps/worker/src/index.ts`)

Single file. Polls `runs` table every 2 seconds. Claims a row by setting `status="running"`, calls `runJob()`, writes result back.

### Shared packages

| Package | Key file | Purpose |
|---|---|---|
| `@esflows/types` | `src/index.ts` | `NodeKind`, `RunStatus`, `NODE_DEFS`, `MODEL_REGISTRY`, `JobPayload` |
| `@esflows/db` | `src/schema.ts` | Drizzle schema for `projects` and `runs` tables |
| `@esflows/db` | `src/client.ts` | libsql + Drizzle client singleton |
| `@esflows/ai-adapters` | `src/replicate.ts` | Replicate REST adapter (no SDK) |

---

## 8. How to extend

### Add a new selectable model

Open `packages/types/src/index.ts` and add an entry to `MODEL_REGISTRY`:

```typescript
export const MODEL_REGISTRY = {
  "image-gen": [
    { id: "black-forest-labs/flux-schnell", label: "Flux Schnell" },
    { id: "black-forest-labs/flux-dev",     label: "Flux Dev" },
    { id: "stability-ai/sdxl",              label: "SDXL" },
    { id: "your-org/your-model",            label: "Your Model" },  // ← add here
  ],
  ...
```

The model ID must be the Replicate model path (e.g. `owner/model-name`). It will appear in the dropdown immediately — no other code changes needed.

### Add a new node type

1. **Add the kind** to `NodeKind` in `packages/types/src/index.ts`
2. **Add its port definitions** to `NODE_DEFS`
3. **Add its model list** to `MODEL_REGISTRY` if applicable
4. **Create the component**: copy `apps/web/src/canvas/nodes/ImageGenNode.tsx` → rename, change `nodeKind`, icon, label, models
5. **Register it** in `apps/web/src/canvas/Canvas.tsx` under `nodeTypes`
6. **Add it to the toolbar** in `apps/web/src/canvas/Toolbar.tsx`
7. **Handle its payload** in `apps/worker/src/index.ts` and `packages/ai-adapters/src/replicate.ts`

### Add a new AI provider

1. Create `packages/ai-adapters/src/google.ts` (or alibaba, byteplus, etc.)
2. Implement the same signature as `runReplicate`: `(payload: JobPayload, token: string) => Promise<JobResult>`
3. In `packages/ai-adapters/src/index.ts`, export a `runJob(payload, provider)` dispatcher
4. In the worker, select provider based on the model ID prefix or a new `provider` field on the payload

### Add image → image nodes

The `image-to-image` NodeKind and its `ImageToImagePayload` are already defined in `packages/types`. The Replicate adapter already handles it. You only need to build the UI component (read `data.outputUrl` from the upstream Image Gen node via the edge, pass it as `imageUrl` in the payload).

---

## 9. Production upgrade path

The local build is deliberately simple. Here is the minimal set of changes to go to production:

| Concern | Local (now) | Production |
|---|---|---|
| **Database** | SQLite file (`esflows.db`) | Postgres via Supabase. Change `DATABASE_URL` and swap Drizzle dialect to `pg` |
| **Worker hosting** | Bun process on your Mac | Docker container or VPS (Contabo, Render, Railway). No code change needed — same `apps/worker/src/index.ts` |
| **Job queue** | DB polling every 2 seconds | BullMQ + Redis. Replace the poll loop in `index.ts` with `new Worker("runs", processor, { connection })` |
| **Auth** | `DEV_USER_ID=local-dev-user` hardcoded | Supabase Auth (magic link). Add `@supabase/supabase-js` and read `userId` from the session token in tRPC context |
| **File storage** | Replicate CDN URLs (ephemeral) | Download and re-upload to Supabase Storage or R2 for permanent links |
| **Secrets** | `.env.local` files | Environment variables on Vercel (web) and your VPS (worker) |

The architecture was designed so each of these swaps is independent — you can do them one at a time.

---

## 10. Troubleshooting

### `zsh: command not found: bun`

Bun is installed but not on your PATH. Add to `~/.zshrc`:
```bash
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"
```
Then run `source ~/.zshrc`.

### Canvas loads but nodes don't appear

The project is created automatically on load. If tRPC calls are failing, check:
- Is the web server running? (`bun run --cwd apps/web dev`)
- Does `apps/web/.env.local` have `DATABASE_URL`?

### Image Gen runs but status stays "queued" forever

The worker is not running. Start it: `bun run --cwd apps/worker dev`

Check that `apps/worker/.env.local` has `REPLICATE_API_TOKEN` set.

### Replicate returns 401

Your `REPLICATE_API_TOKEN` is missing or invalid. Get one at replicate.com/account/api-tokens and add it to both `.env.local` files.

### Node border turns red

The error message is shown inside the node body. Common causes:
- Empty prompt (prompt is required)
- Invalid Replicate model ID (check exact `owner/model-name` format)
- Replicate API token missing or expired

### `@libsql/client` webpack error during `bun run dev`

This is a known issue with native binaries in Next.js. The fix is already in `apps/web/next.config.ts` (webpack externals function + `serverExternalPackages`). If you see it again after adding new packages, add the native package name to both lists.

### TypeScript errors about `webpack` types in `next.config.ts`

The webpack config uses `config: any` to avoid a missing `@types/webpack` dependency. This is intentional — Next.js bundles its own webpack and the type definitions are internal.

---

## Quick reference

```bash
# Install
bun install

# Dev (both processes)
bun run dev

# Dev (separate)
bun run --cwd apps/web dev
bun run --cwd apps/worker dev

# Type check
bun run --cwd apps/web typecheck

# Push DB schema changes
bun run db:push

# Full build
bun run build
```

---

*Built with Next.js 15 · React Flow v12 · tRPC v11 · Drizzle ORM · Bun 1.3+*
