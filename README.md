# ESFlows AI — Local MVP (Option 2)

Node-based AI creative canvas. Local-first: SQLite + DB-polling worker. Zero Docker, zero Redis, zero cloud services except Replicate.

---

## Wake-up checklist (do this when you open the laptop)

### Step 1 — Add your Replicate token
Edit [`apps/web/.env.local`](apps/web/.env.local):
```
REPLICATE_API_TOKEN=r8_your_token_here
```
Also add it to [`apps/worker/.env.local`](apps/worker/.env.local):
```
REPLICATE_API_TOKEN=r8_your_token_here
```
Get a token at https://replicate.com/account/api-tokens

### Step 2 — Start both processes (two terminals)

**Terminal 1 — Web server:**
```bash
bun run --cwd apps/web dev
# → http://localhost:3000
```

**Terminal 2 — Worker (polls DB and calls Replicate):**
```bash
bun run --cwd apps/worker dev
```

Or start both at once:
```bash
bun run dev
```

### Step 3 — Use the canvas
1. Open http://localhost:3000
2. Click **+ Prompt**, type a prompt (e.g. `a red panda on a snowy mountain`)
3. Click **+ Image Gen**
4. Click **+ Output**
5. Connect: Prompt → Image Gen → Output (drag the green dot on the right to the purple dot on the left)
6. Click **Run** on the Image Gen node
7. Watch the status ring go queued → running → done
8. The image appears in both the Image Gen node and the Output node

---

## Architecture

```
┌─────────────────────────────┐
│  Browser (localhost:3000)   │
│  React Flow canvas           │
│  Zustand store               │
│  tRPC client → polls runs   │
└──────────┬──────────────────┘
           │ HTTP (tRPC)
┌──────────▼──────────────────┐
│  Next.js 15 server           │
│  /api/trpc → routers         │
│  projects: list/create/save  │
│  runs: enqueue/get           │
│  DB: SQLite via @libsql      │
└──────────┬──────────────────┘
           │ SQLite file (esflows.db)
┌──────────▼──────────────────┐
│  Worker (Bun process)        │
│  polls DB every 2s           │
│  claims queued runs          │
│  calls Replicate API         │
│  writes result + outputUrl   │
└─────────────────────────────┘
```

## Stack

| Layer | Tech |
|---|---|
| Runtime | Bun 1.3+ |
| Web | Next.js 15 (App Router) + tRPC v11 |
| Canvas | @xyflow/react v12 (React Flow) |
| State | Zustand |
| DB | SQLite via @libsql/client + Drizzle ORM |
| Worker | Bun process, DB-polling (no Redis) |
| AI | Replicate (HTTP fetch, no SDK) |
| Auth | None locally (DEV_USER_ID=local-dev-user) |

## Repo layout

```
apps/
  web/            Next.js 15
  worker/         Bun DB-polling worker
packages/
  types/          NodeKind, PortDef, RunStatus, JobPayload
  db/             Drizzle schema + libsql client
  ai-adapters/    Replicate adapter (fetch-based)
  queue/          In-process queue (unused now, kept for BullMQ swap)
```

## Upgrade path when ready

| Now (local) | Later (production) |
|---|---|
| SQLite (esflows.db) | Postgres via Supabase |
| DB-polling worker | BullMQ + Redis on Contabo/Tencent VPS |
| No auth | Supabase Auth (magic link) |
| Replicate only | Add Google AI Studio, Alibaba, BytePlus adapters |
| Filesystem storage | Supabase Storage → R2 |
| `./storage/` | Supabase Storage / R2 |

## Smoke test results (ran 2026-05-11)
- Canvas: HTTP 200 ✓
- `projects.create` tRPC: creates row in SQLite ✓
- `runs.enqueue` tRPC: inserts queued run ✓
- Worker: polls DB, claims run, calls Replicate, writes result ✓
- `runs.get` tRPC: returns live status ✓
- End-to-end auth: 401 with fake token → will be image URL with real token ✓
