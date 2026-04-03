#!/usr/bin/env bash
# ============================================================
# start.sh — AgentMerge local dev launcher
#
# Starts:
#   1. Infra (Postgres, Redis, ChromaDB) via Docker Compose
#   2. FastAPI backend  (uvicorn, local venv)
#   3. Agent worker     (local venv)
#   4. Next.js frontend (npm run dev)
#
# Usage:
#   chmod +x start.sh && ./start.sh
#
# Stop everything:  Ctrl+C  (all child processes are cleaned up)
# ============================================================
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
FRONTEND_DIR="$REPO_ROOT/frontend"
VENV="$BACKEND_DIR/.venv"
LOG_DIR="$REPO_ROOT/.logs"

# ── Colours ──────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

info()    { echo -e "${CYAN}[AgentMerge]${RESET} $*"; }
success() { echo -e "${GREEN}[AgentMerge]${RESET} $*"; }
warn()    { echo -e "${YELLOW}[AgentMerge]${RESET} $*"; }
die()     { echo -e "${RED}[AgentMerge] ERROR:${RESET} $*" >&2; exit 1; }

# ── Prereq checks ─────────────────────────────────────────────
command -v docker   >/dev/null 2>&1 || die "docker not found. Install Docker Desktop."
command -v node     >/dev/null 2>&1 || die "node not found. Install Node.js 18+."
command -v npm      >/dev/null 2>&1 || die "npm not found."
command -v python3  >/dev/null 2>&1 || die "python3 not found. Install Python 3.11+."

# ── Local env overrides (backend/worker point to localhost) ───
# The .env file uses Docker service names (postgres, redis, chromadb).
# When running processes natively on the host we override with localhost.
export DATABASE_URL="postgresql+asyncpg://postgres:secret@localhost:5432/agentmerge"
export REDIS_URL="redis://localhost:6379"
export CHROMA_HOST="localhost"
export CHROMA_PORT="8001"
export NEXT_PUBLIC_API_URL="http://localhost:8000"
export NEXT_PUBLIC_WS_URL="ws://localhost:8000"

# Load other vars from .env (API keys, JWT_SECRET, GitHub OAuth, NextAuth)
# without overriding the localhost overrides we just set above.
if [ -f "$REPO_ROOT/.env" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    # Skip comments and empty lines
    [[ "$line" =~ ^\s*# ]] && continue
    [[ -z "$line" ]] && continue
    key="${line%%=*}"
    # Don't override infra URLs we already set
    case "$key" in
      DATABASE_URL|REDIS_URL|CHROMA_HOST|CHROMA_PORT|NEXT_PUBLIC_API_URL|NEXT_PUBLIC_WS_URL) continue ;;
    esac
    export "$line" 2>/dev/null || true
  done < "$REPO_ROOT/.env"
fi

# Ensure NextAuth knows its public URL
export NEXTAUTH_URL="${NEXTAUTH_URL:-http://localhost:3000}"

# ── PIDs tracking ─────────────────────────────────────────────
PIDS=()

cleanup() {
  echo ""
  info "Shutting down all services…"

  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done

  info "Stopping Docker infra…"
  docker compose -f "$REPO_ROOT/docker-compose.yml" stop postgres redis chromadb 2>/dev/null || true

  success "All services stopped. Goodbye! 👋"
}

trap cleanup EXIT INT TERM

# ── Log dir ───────────────────────────────────────────────────
mkdir -p "$LOG_DIR"

# ── 1. Start infra via Docker Compose ─────────────────────────
echo ""
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${BOLD}  AgentMerge — Local Dev Stack                ${RESET}"
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""

info "Killing any stale processes on :8000 and :3000…"
fuser -k -TERM 8000/tcp 2>/dev/null || true
fuser -k -TERM 3000/tcp 2>/dev/null || true
sleep 1

info "Starting Docker infra (Postgres · Redis · ChromaDB)…"
docker compose -f "$REPO_ROOT/docker-compose.yml" up -d --pull missing --remove-orphans postgres redis chromadb

# ── 2. Wait for infra to be healthy ───────────────────────────
info "Waiting for Postgres to be ready…"
until docker compose -f "$REPO_ROOT/docker-compose.yml" exec -T postgres \
  pg_isready -U postgres -q 2>/dev/null; do
  sleep 1
done
success "Postgres is ready ✓"

info "Waiting for Redis to be ready…"
until docker compose -f "$REPO_ROOT/docker-compose.yml" exec -T redis \
  redis-cli ping 2>/dev/null | grep -q PONG; do
  sleep 1
done
success "Redis is ready ✓"

info "Waiting for ChromaDB to be ready (first start may take ~30s)…"
CHROMA_TIMEOUT=90
CHROMA_ELAPSED=0
until curl -sf http://localhost:8001/api/v2/heartbeat >/dev/null 2>&1; do
  sleep 2
  CHROMA_ELAPSED=$((CHROMA_ELAPSED + 2))
  if [ $CHROMA_ELAPSED -ge $CHROMA_TIMEOUT ]; then
    die "ChromaDB did not start within ${CHROMA_TIMEOUT}s. Check logs: docker logs agentmerge-chromadb-1"
  fi
  printf "\r${CYAN}[AgentMerge]${RESET} ChromaDB starting… ${CHROMA_ELAPSED}s / ${CHROMA_TIMEOUT}s"
done
printf "\n"
success "ChromaDB is ready ✓"

# ── 3. Python venv ────────────────────────────────────────────
if [ ! -f "$VENV/bin/activate" ]; then
  warn "Python venv not found — creating $VENV…"
  python3 -m venv "$VENV"
  info "Installing backend dependencies…"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q -r "$BACKEND_DIR/requirements.txt"
fi
PYTHON="$VENV/bin/python"

# ── 4. Run Alembic migrations ─────────────────────────────────
info "Running database migrations…"
(cd "$BACKEND_DIR" && "$VENV/bin/alembic" upgrade head) \
  >> "$LOG_DIR/migrations.log" 2>&1 \
  && success "Migrations applied ✓" \
  || warn "Migration step had warnings — see .logs/migrations.log"

# ── 5. Start FastAPI backend ───────────────────────────────────
info "Starting FastAPI backend on :8000…"
(
  cd "$BACKEND_DIR"
  "$VENV/bin/uvicorn" app.main:app \
    --host 0.0.0.0 --port 8000 --reload \
    >> "$LOG_DIR/backend.log" 2>&1
) &
PIDS+=($!)
info "Backend PID: ${PIDS[-1]}  (logs → .logs/backend.log)"

# Wait for backend to accept connections
info "Waiting for backend API to be ready…"
until curl -sf http://localhost:8000/health >/dev/null 2>&1; do
  sleep 1
done
success "Backend is ready ✓"

# ── 6. Start agent worker ──────────────────────────────────────
info "Starting agent worker…"
(
  cd "$BACKEND_DIR"
  "$PYTHON" -m app.workers.agent_worker \
    >> "$LOG_DIR/worker.log" 2>&1
) &
PIDS+=($!)
info "Worker PID:  ${PIDS[-1]}  (logs → .logs/worker.log)"

# ── 7. Start Next.js frontend ──────────────────────────────────
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  warn "node_modules not found — running npm install…"
  (cd "$FRONTEND_DIR" && npm install --silent)
fi

info "Starting Next.js frontend on :3000…"
(
  cd "$FRONTEND_DIR"
  npm run dev 2>&1
) > "$LOG_DIR/frontend.log" 2>&1 &
PIDS+=($!)
info "Frontend PID: ${PIDS[-1]}  (logs → .logs/frontend.log)"

# ── Ready ──────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
success "All services running! 🚀"
echo ""
echo -e "  ${BOLD}Frontend  ${RESET}→  http://localhost:3000"
echo -e "  ${BOLD}Backend   ${RESET}→  http://localhost:8000"
echo -e "  ${BOLD}API docs  ${RESET}→  http://localhost:8000/docs"
echo -e "  ${BOLD}ChromaDB  ${RESET}→  http://localhost:8001"
echo -e "  ${BOLD}Postgres  ${RESET}→  localhost:5432  (db: agentmerge)"
echo -e "  ${BOLD}Redis     ${RESET}→  localhost:6379"
echo ""
echo -e "  ${YELLOW}Logs${RESET} in .logs/  │  Press ${BOLD}Ctrl+C${RESET} to stop everything"
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""

# ── Stream logs to terminal with per-service colour labels ───
# Each service log is tailed and every line is prefixed with
# a coloured service name so output is immediately identifiable.

stream_log() {
  local label="$1" colour="$2" file="$3"
  # Wait for log file to appear (service may not have written yet)
  local waited=0
  until [ -f "$file" ]; do sleep 0.5; waited=$((waited+1)); [ $waited -gt 20 ] && break; done
  tail -n 0 -f "$file" 2>/dev/null | while IFS= read -r line; do
    echo -e "${colour}[${label}]${RESET} $line"
  done &
  PIDS+=($!)
}

stream_log "backend " "$GREEN"  "$LOG_DIR/backend.log"
stream_log "worker  " "$CYAN"   "$LOG_DIR/worker.log"
stream_log "frontend" "$YELLOW" "$LOG_DIR/frontend.log"

# Keep script alive until Ctrl+C
wait
