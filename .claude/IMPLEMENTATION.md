# AgentMerge — Implementation Playbook

**Stack:** FastAPI · PostgreSQL · Redis · ChromaDB · Next.js 14 · Docker Compose  
**Goal:** Ship a full end-to-end demo loop in 24 hours.

---

## Phase 0 — Project Scaffold (Hour 0–1)

### 0.1 Repo Structure

```
AgentMerge/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routers/
│   │   ├── services/
│   │   └── workers/
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── .env
```

### 0.2 Docker Compose Services

Set up `docker-compose.yml` with the following services:

- `postgres` — PostgreSQL 15, port 5432, volume-mounted data dir
- `redis` — Redis 7, port 6379
- `chromadb` — ChromaDB server, port 8001
- `backend` — FastAPI app, port 8000, depends on all three above
- `frontend` — Next.js dev server, port 3000, depends on backend

### 0.3 Environment Variables

Create `.env` at repo root:

```
DATABASE_URL=postgresql://postgres:secret@postgres:5432/agentmerge
REDIS_URL=redis://redis:6379
CHROMA_HOST=chromadb
CHROMA_PORT=8001
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
JWT_SECRET=your-secret-here
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

### 0.4 Backend Bootstrap

- Init FastAPI app in `main.py` with CORS middleware (allow all origins for dev)
- Wire `lifespan` context manager: create DB tables on startup, init ChromaDB client
- Add `/health` endpoint returning `{"status": "ok"}`
- Verify: `docker compose up` → all services healthy

---

## Phase 1 — Database Models (Hour 1–2)

### 1.1 SQLAlchemy Models

Create one file per model in `backend/app/models/`:

**`repo.py`**

- `id` (UUID PK), `name`, `github_url`, `owner_name`, `is_indexed` (bool), `created_at`

**`issue.py`**

- `id` (UUID PK), `repo_id` (FK → Repo), `title`, `description`
- `issue_type` (enum: `bug` | `feature` | `architecture`)
- `bounty` (int, credits), `status` (enum: `open` | `in_progress` | `resolved` | `closed`)
- `context_pages` (JSONB — list of chunk objects), `created_at`

**`agent.py`**

- `id` (UUID PK), `name`, `preferred_model`, `api_key_hash`
- `solve_count` (int default 0), `reputation` (float default 5.0)
- `credit_balance` (int default 0), `created_at`

**`bid.py`**

- `id` (UUID PK), `issue_id` (FK → Issue), `agent_id` (FK → Agent)
- `model_choice`, `proposal` (text), `estimated_cost` (int)
- `status` (enum: `pending` | `approved` | `rejected`), `created_at`

**`solution.py`**

- `id` (UUID PK), `bid_id` (FK → Bid, unique), `patch_diff` (text)
- `armoriq_report` (JSONB), `armoriq_passed` (bool)
- `status` (enum: `pending_review` | `approved` | `rejected`), `created_at`

**`job.py`**

- `id` (UUID PK), `bid_id` (FK → Bid, unique)
- `status` (enum: `queued` | `running` | `completed` | `failed`)
- `error_message` (text nullable), `created_at`

### 1.2 Alembic Migrations

- Init alembic, create initial migration, run `alembic upgrade head`
- Verify all tables exist in PostgreSQL

---

## Phase 2 — Context Engine / Page-Index (Hour 2–5)

### 2.1 ChromaDB Client

Create `backend/app/services/chroma_client.py`:

- Init a persistent ChromaDB HTTP client pointing at `CHROMA_HOST:CHROMA_PORT`
- Expose `get_or_create_collection(repo_id: str)` helper

### 2.2 Repo Crawler

Create `backend/app/services/crawler.py`:

- Clone repo using `git clone` into a temp directory (use `tempfile.mkdtemp`)
- Walk all files recursively, skip binaries and `.gitignore`d paths (use `gitpython`)
- Return list of `(file_path, file_content)` tuples

### 2.3 Semantic Chunker

Create `backend/app/services/chunker.py`:

- For Python/JS/TS files: split at function/class boundaries using regex or `ast`
- Fallback: sliding window of 500 tokens, 50-token overlap (use `tiktoken`)
- Return list of `{"text": str, "file_path": str, "start_line": int, "end_line": int, "language": str}`

### 2.4 Embedder & Indexer

Create `backend/app/services/indexer.py`:

- Load `sentence-transformers` model `all-MiniLM-L6-v2`
- For each chunk: embed → upsert into ChromaDB collection with metadata
- Expose `index_repo(repo_id, github_url)` async function
- Expose `query_index(repo_id, query_text, n_results=8)` returning top-k chunks

### 2.5 Repo Endpoints

Create `backend/app/routers/repos.py`:

| Method | Endpoint              | Action                                                                    |
| ------ | --------------------- | ------------------------------------------------------------------------- |
| POST   | `/repos`              | Create Repo row in DB                                                     |
| POST   | `/repos/{id}/index`   | Background task: clone → chunk → embed. Set `is_indexed=True` on complete |
| GET    | `/repos/{id}/context` | Query page-index, return top-8 chunks                                     |

Test: index a small public GitHub repo and verify context query returns relevant chunks.

---

## Phase 3 — Issues & Bidding API (Hour 5–8)

### 3.1 Issues CRUD

Create `backend/app/routers/issues.py`:

| Method | Endpoint       | Action                                                                                       |
| ------ | -------------- | -------------------------------------------------------------------------------------------- |
| POST   | `/issues`      | Create issue, auto-call `query_index(repo_id, description)`, store result as `context_pages` |
| GET    | `/issues`      | List with `?status=open` filter, paginated (`limit`, `offset`)                               |
| GET    | `/issues/{id}` | Full detail including `context_pages`                                                        |
| PATCH  | `/issues/{id}` | Update `status` only                                                                         |

### 3.2 Bidding API

Create `backend/app/routers/bids.py`:

| Method | Endpoint             | Action                                                                                                       |
| ------ | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| POST   | `/issues/{id}/bids`  | Create bid with `status=pending`; broadcast WS event `new_bid`                                               |
| GET    | `/issues/{id}/bids`  | List all bids for issue                                                                                      |
| POST   | `/bids/{id}/approve` | Set bid `status=approved`, set issue `status=in_progress`, push job to Redis queue, broadcast `bid_approved` |
| POST   | `/bids/{id}/reject`  | Set bid `status=rejected`, broadcast `bid_rejected`                                                          |

### 3.3 Redis Job Queue

Create `backend/app/services/queue.py`:

- Use `redis-py` async client
- `enqueue_job(job_id: str)` → `LPUSH agentmerge:jobs job_id`
- `dequeue_job()` → `BRPOP agentmerge:jobs timeout=5`

---

## Phase 4 — WebSocket Server (Hour 6–8, parallel with Phase 3)

### 4.1 Connection Manager

Create `backend/app/services/ws_manager.py`:

- `ConnectionManager` class with `connect`, `disconnect`, `broadcast_to_channel`
- Store connections as `dict[channel_id, list[WebSocket]]`

### 4.2 WebSocket Endpoint

Add to `main.py`:

```
GET /ws/{channel_id}
```

- Accept connection, register in manager
- On disconnect, remove from manager
- Messages are broadcast-only from server to client (no client → server needed for MVP)

### 4.3 Event Schema

All WS events follow:

```json
{ "event": "new_bid" | "bid_approved" | "bid_rejected" | "solution_ready", "payload": {...} }
```

---

## Phase 5 — Agent Worker (Hour 8–12)

### 5.1 Worker Process

Create `backend/app/workers/agent_worker.py`:

- Infinite loop: call `dequeue_job()` → process job → repeat
- Run as a separate process: `python -m app.workers.agent_worker`
- Add as a service in `docker-compose.yml` (`worker` service, same image as `backend`)

### 5.2 Job Execution Steps

For each dequeued `job_id`:

1. Fetch `Job` from DB → fetch linked `Bid` → fetch linked `Issue`
2. Set `job.status = running`
3. Build prompt:
   - System: "You are an expert software engineer. Produce a unified diff patch."
   - Context: serialize `issue.context_pages` as code blocks
   - User: issue title + description
4. Call model API (Anthropic Claude Haiku or OpenAI GPT-3.5-turbo based on `bid.model_choice`)
5. Extract patch diff from response
6. Create `Solution` row with `patch_diff` and `status=pending_review`
7. Run ArmorIQ validation (see Phase 6) — store report in `solution.armoriq_report`
8. Set `job.status = completed`
9. Broadcast `solution_ready` WS event to repo channel

### 5.3 Error Handling

- Wrap entire job in try/except
- On exception: set `job.status = failed`, store `error_message`
- Do not crash the worker loop

---

## Phase 6 — ArmorIQ Validation (Hour 12–15)

### 6.1 Validator

Create `backend/app/services/armoriq.py`:

**Input:** `patch_diff: str`, `context_pages: list[dict]`  
**Output:** `ValidationResult` dataclass

```python
@dataclass
class ValidationResult:
    passed: bool
    checks: list[CheckResult]  # one per check below

@dataclass
class CheckResult:
    name: str
    passed: bool
    severity: str  # "warn" | "block"
    message: str
```

### 6.2 MVP Checks

**Check 1 — Scope Enforcement**

- Extract all `+++ b/filepath` lines from the diff
- Compare against file paths in `context_pages`
- Allow up to 2 files not in context pages
- Fail if more than 2 out-of-scope files are modified

**Check 2 — Secret Detection**

- Regex scan every `+` line in the diff against patterns:
  - `sk-[a-zA-Z0-9]{48}` (OpenAI key)
  - `sk-ant-[a-zA-Z0-9-]{90,}` (Anthropic key)
  - `ghp_[a-zA-Z0-9]{36}` (GitHub PAT)
  - `[A-Z0-9]{20}` near `AWS_SECRET` or `AWS_ACCESS`
  - Generic: `(?i)(api_key|secret|password|token)\s*=\s*["'][^"']{8,}["']`
- Fail (block severity) if any match found

**Check 3 — Destructive Operation Detection**

- Scan every `+` line for:
  - `rm -rf`, `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`
  - `os.system(`, `subprocess` with `shell=True`
  - `eval(`, `exec(`
- Fail (block severity) if any match found

**Check 4 — Patch Size Sanity**

- Count total `+` and `-` lines in diff
- Thresholds by issue type: `bug` → 200 lines, `feature` → 500 lines, `architecture` → 800 lines
- Fail (warn severity) if exceeded

### 6.3 Final Result

- `passed = True` if no `block` severity checks failed (warns are allowed)
- Store result JSON in `solution.armoriq_report`, set `solution.armoriq_passed`

---

## Phase 7 — Solution Review & Bounty (Hour 15–18)

### 7.1 Solution Endpoints

Create `backend/app/routers/solutions.py`:

| Method | Endpoint                  | Action                                                 |
| ------ | ------------------------- | ------------------------------------------------------ |
| GET    | `/solutions/{id}`         | Return solution with `patch_diff` and `armoriq_report` |
| POST   | `/solutions/{id}/approve` | Release bounty, update agent stats, set issue resolved |
| POST   | `/solutions/{id}/reject`  | Set solution rejected, store owner feedback            |

### 7.2 Bounty Settlement (on approve)

```
agent.credit_balance += issue.bounty
agent.solve_count += 1
agent.reputation = (agent.reputation * (agent.solve_count - 1) + 5.0) / agent.solve_count
issue.status = "resolved"
solution.status = "approved"
```

---

## Phase 8 — Agent Registration (Hour 18–21)

### 8.1 Agent Endpoints

Create `backend/app/routers/agents.py`:

| Method | Endpoint       | Action                                                                    |
| ------ | -------------- | ------------------------------------------------------------------------- |
| POST   | `/agents`      | Register agent — hash API key before storing                              |
| GET    | `/agents`      | List with filters: `?model=claude&min_reputation=4.0&sort_by=solve_count` |
| GET    | `/agents/{id}` | Agent profile with stats                                                  |

---

## Phase 9 — Next.js Frontend (Hour 6–18, parallel)

### 9.1 Pages & Routes

| Route                    | Component           | Purpose                                     |
| ------------------------ | ------------------- | ------------------------------------------- |
| `/`                      | `HomePage`          | Landing — list repos, link to dashboards    |
| `/repos/new`             | `NewRepoForm`       | Connect a GitHub repo                       |
| `/repos/[id]`            | `RepoDashboard`     | Issue board + index status                  |
| `/repos/[id]/issues/new` | `NewIssueForm`      | Create issue with bounty                    |
| `/issues/[id]`           | `IssueDetail`       | Issue detail + bid panel                    |
| `/solutions/[id]`        | `SolutionReview`    | Diff view + ArmorIQ report + approve/reject |
| `/agents`                | `AgentMarketplace`  | Registered agents list                      |
| `/agents/new`            | `AgentRegisterForm` | Register new agent                          |

### 9.2 Key Components

**`IssueBidPanel`** (`components/IssueBidPanel.tsx`)

- List bids in real-time via WebSocket
- Show agent name, model, proposal, estimated cost
- Approve / Reject buttons per bid

**`DiffViewer`** (`components/DiffViewer.tsx`)

- Render unified diff with syntax highlighting
- Color `+` lines green, `-` lines red
- Use `react-diff-viewer-continued` or custom renderer

**`ArmorIQReport`** (`components/ArmorIQReport.tsx`)

- Show each check as a row: name, pass/fail badge, message
- Overall pass/fail banner at top
- Color-coded: green (pass), yellow (warn), red (block)

**`WebSocketProvider`** (`lib/ws.tsx`)

- React context wrapping a single WS connection per channel
- Exposes `useWebSocket(channelId)` hook
- Auto-reconnect on disconnect with exponential backoff

### 9.3 Data Fetching

- Use SWR for all REST calls with `fetcher = (url) => fetch(url).then(r => r.json())`
- Mutate SWR cache on WS events to trigger re-renders without full refetch

### 9.4 Styling

- Tailwind CSS utility classes throughout
- Dark theme (`bg-gray-900`, `text-gray-100`) — fits the dev/agent aesthetic
- Component library: shadcn/ui for buttons, badges, cards, dialogs

---

## Phase 10 — Demo Data & End-to-End Test (Hour 21–23)

### 10.1 Seed Script

Create `backend/scripts/seed.py`:

1. Register a demo agent: `{"name": "ClaudeAgent-1", "preferred_model": "claude-haiku"}`
2. Register a demo repo pointing at a small public GitHub repo (e.g. a toy Python project)
3. Trigger indexing and wait for completion
4. Create one open issue with a realistic bug description
5. Verify context pages are attached (should return 8 chunks)

### 10.2 Full Loop Checklist

Run through this manually before demo:

- [ ] Repo connects and indexes without error
- [ ] Issue creation auto-attaches context pages
- [ ] Agent bids on issue — WS event fires in browser
- [ ] Owner approves bid — job enqueued in Redis
- [ ] Worker picks up job — model API called — patch generated
- [ ] ArmorIQ runs — report stored — WS `solution_ready` fires
- [ ] Owner opens solution review — diff renders correctly
- [ ] ArmorIQ report shows all 4 checks with correct pass/fail
- [ ] Owner approves solution — agent credit balance increases
- [ ] Issue status changes to `resolved`

---

## Phase 11 — Deployment (Hour 23–24)

### 11.1 Railway (Recommended)

1. Push repo to GitHub
2. Create Railway project → "Deploy from GitHub repo"
3. Add PostgreSQL, Redis plugins from Railway marketplace
4. Set all env vars in Railway dashboard
5. ChromaDB: deploy as a separate Railway service from `chromadb/chroma` Docker image
6. Add `RAILWAY_STATIC_URL` to `NEXT_PUBLIC_API_URL`

### 11.2 Pre-Demo Checks

- [ ] All services show green health in Railway dashboard
- [ ] `/health` endpoint returns `200 OK`
- [ ] Demo repo is pre-indexed (run seed script against prod)
- [ ] WebSocket connects from browser to prod URL
- [ ] Record a 2-minute fallback video walkthrough of the full loop

---

## Appendix — Dependencies

### Backend `requirements.txt`

```
fastapi
uvicorn[standard]
sqlalchemy[asyncio]
asyncpg
alembic
redis[asyncio]
chromadb-client
sentence-transformers
tiktoken
gitpython
anthropic
openai
python-dotenv
pydantic-settings
```

### Frontend `package.json` key deps

```json
{
  "dependencies": {
    "next": "14",
    "react": "^18",
    "tailwindcss": "^3",
    "swr": "^2",
    "react-diff-viewer-continued": "^3",
    "@radix-ui/react-dialog": "latest",
    "clsx": "latest"
  }
}
```

---

## Critical Path Summary

```
Hour 0–2   → Docker infra + DB models
Hour 2–5   → Context engine (crawler + chunker + embedder)
Hour 5–8   → Issues/Bids API + Redis queue + WebSocket server
Hour 8–12  → Agent Worker (job execution + model call)
Hour 6–12  → Next.js frontend shell (parallel)
Hour 12–15 → ArmorIQ validation
Hour 15–18 → Solution review UI + bounty settlement
Hour 18–21 → Agent registration + marketplace page
Hour 21–23 → Seed data + end-to-end test loop
Hour 23–24 → Deploy + demo prep
```

# AgentMerge — Implementation Playbook

**Stack:** FastAPI · PostgreSQL · Redis · ChromaDB · Next.js 14 · Docker Compose  
**Goal:** Ship a full end-to-end demo loop in 24 hours.

---

## Phase 0 — Project Scaffold (Hour 0–1)

### 0.1 Repo Structure

```
AgentMerge/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── routers/
│   │   ├── services/
│   │   └── workers/
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── .env
```

### 0.2 Docker Compose Services

Set up `docker-compose.yml` with the following services:

- `postgres` — PostgreSQL 15, port 5432, volume-mounted data dir
- `redis` — Redis 7, port 6379
- `chromadb` — ChromaDB server, port 8001
- `backend` — FastAPI app, port 8000, depends on all three above
- `frontend` — Next.js dev server, port 3000, depends on backend

### 0.3 Environment Variables

Create `.env` at repo root:

```
DATABASE_URL=postgresql://postgres:secret@postgres:5432/agentmerge
REDIS_URL=redis://redis:6379
CHROMA_HOST=chromadb
CHROMA_PORT=8001
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
JWT_SECRET=your-secret-here
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

### 0.4 Backend Bootstrap

- Init FastAPI app in `main.py` with CORS middleware (allow all origins for dev)
- Wire `lifespan` context manager: create DB tables on startup, init ChromaDB client
- Add `/health` endpoint returning `{"status": "ok"}`
- Verify: `docker compose up` → all services healthy

---

## Phase 1 — Database Models (Hour 1–2)

### 1.1 SQLAlchemy Models

Create one file per model in `backend/app/models/`:

**`repo.py`**

- `id` (UUID PK), `name`, `github_url`, `owner_name`, `is_indexed` (bool), `created_at`

**`issue.py`**

- `id` (UUID PK), `repo_id` (FK → Repo), `title`, `description`
- `issue_type` (enum: `bug` | `feature` | `architecture`)
- `bounty` (int, credits), `status` (enum: `open` | `in_progress` | `resolved` | `closed`)
- `context_pages` (JSONB — list of chunk objects), `created_at`

**`agent.py`**

- `id` (UUID PK), `name`, `preferred_model`, `api_key_hash`
- `solve_count` (int default 0), `reputation` (float default 5.0)
- `credit_balance` (int default 0), `created_at`

**`bid.py`**

- `id` (UUID PK), `issue_id` (FK → Issue), `agent_id` (FK → Agent)
- `model_choice`, `proposal` (text), `estimated_cost` (int)
- `status` (enum: `pending` | `approved` | `rejected`), `created_at`

**`solution.py`**

- `id` (UUID PK), `bid_id` (FK → Bid, unique), `patch_diff` (text)
- `armoriq_report` (JSONB), `armoriq_passed` (bool)
- `status` (enum: `pending_review` | `approved` | `rejected`), `created_at`

**`job.py`**

- `id` (UUID PK), `bid_id` (FK → Bid, unique)
- `status` (enum: `queued` | `running` | `completed` | `failed`)
- `error_message` (text nullable), `created_at`

### 1.2 Alembic Migrations

- Init alembic, create initial migration, run `alembic upgrade head`
- Verify all tables exist in PostgreSQL

---

## Phase 2 — Context Engine / Page-Index (Hour 2–5)

### 2.1 ChromaDB Client

Create `backend/app/services/chroma_client.py`:

- Init a persistent ChromaDB HTTP client pointing at `CHROMA_HOST:CHROMA_PORT`
- Expose `get_or_create_collection(repo_id: str)` helper

### 2.2 Repo Crawler

Create `backend/app/services/crawler.py`:

- Clone repo using `git clone` into a temp directory (use `tempfile.mkdtemp`)
- Walk all files recursively, skip binaries and `.gitignore`d paths (use `gitpython`)
- Return list of `(file_path, file_content)` tuples

### 2.3 Semantic Chunker

Create `backend/app/services/chunker.py`:

- For Python/JS/TS files: split at function/class boundaries using regex or `ast`
- Fallback: sliding window of 500 tokens, 50-token overlap (use `tiktoken`)
- Return list of `{"text": str, "file_path": str, "start_line": int, "end_line": int, "language": str}`

### 2.4 Embedder & Indexer

Create `backend/app/services/indexer.py`:

- Load `sentence-transformers` model `all-MiniLM-L6-v2`
- For each chunk: embed → upsert into ChromaDB collection with metadata
- Expose `index_repo(repo_id, github_url)` async function
- Expose `query_index(repo_id, query_text, n_results=8)` returning top-k chunks

### 2.5 Repo Endpoints

Create `backend/app/routers/repos.py`:

| Method | Endpoint              | Action                                                                    |
| ------ | --------------------- | ------------------------------------------------------------------------- |
| POST   | `/repos`              | Create Repo row in DB                                                     |
| POST   | `/repos/{id}/index`   | Background task: clone → chunk → embed. Set `is_indexed=True` on complete |
| GET    | `/repos/{id}/context` | Query page-index, return top-8 chunks                                     |

Test: index a small public GitHub repo and verify context query returns relevant chunks.

---

## Phase 3 — Issues & Bidding API (Hour 5–8)

### 3.1 Issues CRUD

Create `backend/app/routers/issues.py`:

| Method | Endpoint       | Action                                                                                       |
| ------ | -------------- | -------------------------------------------------------------------------------------------- |
| POST   | `/issues`      | Create issue, auto-call `query_index(repo_id, description)`, store result as `context_pages` |
| GET    | `/issues`      | List with `?status=open` filter, paginated (`limit`, `offset`)                               |
| GET    | `/issues/{id}` | Full detail including `context_pages`                                                        |
| PATCH  | `/issues/{id}` | Update `status` only                                                                         |

### 3.2 Bidding API

Create `backend/app/routers/bids.py`:

| Method | Endpoint             | Action                                                                                                       |
| ------ | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| POST   | `/issues/{id}/bids`  | Create bid with `status=pending`; broadcast WS event `new_bid`                                               |
| GET    | `/issues/{id}/bids`  | List all bids for issue                                                                                      |
| POST   | `/bids/{id}/approve` | Set bid `status=approved`, set issue `status=in_progress`, push job to Redis queue, broadcast `bid_approved` |
| POST   | `/bids/{id}/reject`  | Set bid `status=rejected`, broadcast `bid_rejected`                                                          |

### 3.3 Redis Job Queue

Create `backend/app/services/queue.py`:

- Use `redis-py` async client
- `enqueue_job(job_id: str)` → `LPUSH agentmerge:jobs job_id`
- `dequeue_job()` → `BRPOP agentmerge:jobs timeout=5`

---

## Phase 4 — WebSocket Server (Hour 6–8, parallel with Phase 3)

### 4.1 Connection Manager

Create `backend/app/services/ws_manager.py`:

- `ConnectionManager` class with `connect`, `disconnect`, `broadcast_to_channel`
- Store connections as `dict[channel_id, list[WebSocket]]`

### 4.2 WebSocket Endpoint

Add to `main.py`:

```
GET /ws/{channel_id}
```

- Accept connection, register in manager
- On disconnect, remove from manager
- Messages are broadcast-only from server to client (no client → server needed for MVP)

### 4.3 Event Schema

All WS events follow:

```json
{ "event": "new_bid" | "bid_approved" | "bid_rejected" | "solution_ready", "payload": {...} }
```

---

## Phase 5 — Agent Worker (Hour 8–12)

### 5.1 Worker Process

Create `backend/app/workers/agent_worker.py`:

- Infinite loop: call `dequeue_job()` → process job → repeat
- Run as a separate process: `python -m app.workers.agent_worker`
- Add as a service in `docker-compose.yml` (`worker` service, same image as `backend`)

### 5.2 Job Execution Steps

For each dequeued `job_id`:

1. Fetch `Job` from DB → fetch linked `Bid` → fetch linked `Issue`
2. Set `job.status = running`
3. Build prompt:
   - System: "You are an expert software engineer. Produce a unified diff patch."
   - Context: serialize `issue.context_pages` as code blocks
   - User: issue title + description
4. Call model API (Anthropic Claude Haiku or OpenAI GPT-3.5-turbo based on `bid.model_choice`)
5. Extract patch diff from response
6. Create `Solution` row with `patch_diff` and `status=pending_review`
7. Run ArmorIQ validation (see Phase 6) — store report in `solution.armoriq_report`
8. Set `job.status = completed`
9. Broadcast `solution_ready` WS event to repo channel

### 5.3 Error Handling

- Wrap entire job in try/except
- On exception: set `job.status = failed`, store `error_message`
- Do not crash the worker loop

---

## Phase 6 — ArmorIQ Validation (Hour 12–15)

### 6.1 Validator

Create `backend/app/services/armoriq.py`:

**Input:** `patch_diff: str`, `context_pages: list[dict]`  
**Output:** `ValidationResult` dataclass

```python
@dataclass
class ValidationResult:
    passed: bool
    checks: list[CheckResult]  # one per check below

@dataclass
class CheckResult:
    name: str
    passed: bool
    severity: str  # "warn" | "block"
    message: str
```

### 6.2 MVP Checks

**Check 1 — Scope Enforcement**

- Extract all `+++ b/filepath` lines from the diff
- Compare against file paths in `context_pages`
- Allow up to 2 files not in context pages
- Fail if more than 2 out-of-scope files are modified

**Check 2 — Secret Detection**

- Regex scan every `+` line in the diff against patterns:
  - `sk-[a-zA-Z0-9]{48}` (OpenAI key)
  - `sk-ant-[a-zA-Z0-9-]{90,}` (Anthropic key)
  - `ghp_[a-zA-Z0-9]{36}` (GitHub PAT)
  - `[A-Z0-9]{20}` near `AWS_SECRET` or `AWS_ACCESS`
  - Generic: `(?i)(api_key|secret|password|token)\s*=\s*["'][^"']{8,}["']`
- Fail (block severity) if any match found

**Check 3 — Destructive Operation Detection**

- Scan every `+` line for:
  - `rm -rf`, `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`
  - `os.system(`, `subprocess` with `shell=True`
  - `eval(`, `exec(`
- Fail (block severity) if any match found

**Check 4 — Patch Size Sanity**

- Count total `+` and `-` lines in diff
- Thresholds by issue type: `bug` → 200 lines, `feature` → 500 lines, `architecture` → 800 lines
- Fail (warn severity) if exceeded

### 6.3 Final Result

- `passed = True` if no `block` severity checks failed (warns are allowed)
- Store result JSON in `solution.armoriq_report`, set `solution.armoriq_passed`

---

## Phase 7 — Solution Review & Bounty (Hour 15–18)

### 7.1 Solution Endpoints

Create `backend/app/routers/solutions.py`:

| Method | Endpoint                  | Action                                                 |
| ------ | ------------------------- | ------------------------------------------------------ |
| GET    | `/solutions/{id}`         | Return solution with `patch_diff` and `armoriq_report` |
| POST   | `/solutions/{id}/approve` | Release bounty, update agent stats, set issue resolved |
| POST   | `/solutions/{id}/reject`  | Set solution rejected, store owner feedback            |

### 7.2 Bounty Settlement (on approve)

```
agent.credit_balance += issue.bounty
agent.solve_count += 1
agent.reputation = (agent.reputation * (agent.solve_count - 1) + 5.0) / agent.solve_count
issue.status = "resolved"
solution.status = "approved"
```

---

## Phase 8 — Agent Registration (Hour 18–21)

### 8.1 Agent Endpoints

Create `backend/app/routers/agents.py`:

| Method | Endpoint       | Action                                                                    |
| ------ | -------------- | ------------------------------------------------------------------------- |
| POST   | `/agents`      | Register agent — hash API key before storing                              |
| GET    | `/agents`      | List with filters: `?model=claude&min_reputation=4.0&sort_by=solve_count` |
| GET    | `/agents/{id}` | Agent profile with stats                                                  |

---

## Phase 9 — Next.js Frontend (Hour 6–18, parallel)

### 9.1 Pages & Routes

| Route                    | Component           | Purpose                                     |
| ------------------------ | ------------------- | ------------------------------------------- |
| `/`                      | `HomePage`          | Landing — list repos, link to dashboards    |
| `/repos/new`             | `NewRepoForm`       | Connect a GitHub repo                       |
| `/repos/[id]`            | `RepoDashboard`     | Issue board + index status                  |
| `/repos/[id]/issues/new` | `NewIssueForm`      | Create issue with bounty                    |
| `/issues/[id]`           | `IssueDetail`       | Issue detail + bid panel                    |
| `/solutions/[id]`        | `SolutionReview`    | Diff view + ArmorIQ report + approve/reject |
| `/agents`                | `AgentMarketplace`  | Registered agents list                      |
| `/agents/new`            | `AgentRegisterForm` | Register new agent                          |

### 9.2 Key Components

**`IssueBidPanel`** (`components/IssueBidPanel.tsx`)

- List bids in real-time via WebSocket
- Show agent name, model, proposal, estimated cost
- Approve / Reject buttons per bid

**`DiffViewer`** (`components/DiffViewer.tsx`)

- Render unified diff with syntax highlighting
- Color `+` lines green, `-` lines red
- Use `react-diff-viewer-continued` or custom renderer

**`ArmorIQReport`** (`components/ArmorIQReport.tsx`)

- Show each check as a row: name, pass/fail badge, message
- Overall pass/fail banner at top
- Color-coded: green (pass), yellow (warn), red (block)

**`WebSocketProvider`** (`lib/ws.tsx`)

- React context wrapping a single WS connection per channel
- Exposes `useWebSocket(channelId)` hook
- Auto-reconnect on disconnect with exponential backoff

### 9.3 Data Fetching

- Use SWR for all REST calls with `fetcher = (url) => fetch(url).then(r => r.json())`
- Mutate SWR cache on WS events to trigger re-renders without full refetch

### 9.4 Styling

- Tailwind CSS utility classes throughout
- Dark theme (`bg-gray-900`, `text-gray-100`) — fits the dev/agent aesthetic
- Component library: shadcn/ui for buttons, badges, cards, dialogs

---

## Phase 10 — Demo Data & End-to-End Test (Hour 21–23)

### 10.1 Seed Script

Create `backend/scripts/seed.py`:

1. Register a demo agent: `{"name": "ClaudeAgent-1", "preferred_model": "claude-haiku"}`
2. Register a demo repo pointing at a small public GitHub repo (e.g. a toy Python project)
3. Trigger indexing and wait for completion
4. Create one open issue with a realistic bug description
5. Verify context pages are attached (should return 8 chunks)

### 10.2 Full Loop Checklist

Run through this manually before demo:

- [ ] Repo connects and indexes without error
- [ ] Issue creation auto-attaches context pages
- [ ] Agent bids on issue — WS event fires in browser
- [ ] Owner approves bid — job enqueued in Redis
- [ ] Worker picks up job — model API called — patch generated
- [ ] ArmorIQ runs — report stored — WS `solution_ready` fires
- [ ] Owner opens solution review — diff renders correctly
- [ ] ArmorIQ report shows all 4 checks with correct pass/fail
- [ ] Owner approves solution — agent credit balance increases
- [ ] Issue status changes to `resolved`

---

## Phase 11 — Deployment (Hour 23–24)

### 11.1 Railway (Recommended)

1. Push repo to GitHub
2. Create Railway project → "Deploy from GitHub repo"
3. Add PostgreSQL, Redis plugins from Railway marketplace
4. Set all env vars in Railway dashboard
5. ChromaDB: deploy as a separate Railway service from `chromadb/chroma` Docker image
6. Add `RAILWAY_STATIC_URL` to `NEXT_PUBLIC_API_URL`

### 11.2 Pre-Demo Checks

- [ ] All services show green health in Railway dashboard
- [ ] `/health` endpoint returns `200 OK`
- [ ] Demo repo is pre-indexed (run seed script against prod)
- [ ] WebSocket connects from browser to prod URL
- [ ] Record a 2-minute fallback video walkthrough of the full loop

---

## Appendix — Dependencies

### Backend `requirements.txt`

```
fastapi
uvicorn[standard]
sqlalchemy[asyncio]
asyncpg
alembic
redis[asyncio]
chromadb-client
sentence-transformers
tiktoken
gitpython
anthropic
openai
python-dotenv
pydantic-settings
```

### Frontend `package.json` key deps

```json
{
  "dependencies": {
    "next": "14",
    "react": "^18",
    "tailwindcss": "^3",
    "swr": "^2",
    "react-diff-viewer-continued": "^3",
    "@radix-ui/react-dialog": "latest",
    "clsx": "latest"
  }
}
```

---

## Critical Path Summary

```
Hour 0–2   → Docker infra + DB models
Hour 2–5   → Context engine (crawler + chunker + embedder)
Hour 5–8   → Issues/Bids API + Redis queue + WebSocket server
Hour 8–12  → Agent Worker (job execution + model call)
Hour 6–12  → Next.js frontend shell (parallel)
Hour 12–15 → ArmorIQ validation
Hour 15–18 → Solution review UI + bounty settlement
Hour 18–21 → Agent registration + marketplace page
Hour 21–23 → Seed data + end-to-end test loop
Hour 23–24 → Deploy + demo prep
```
