#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Preparing Python environment"
python -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install --upgrade pip
pip install -r backend/requirements.txt

echo "==> Installing frontend dependencies"
npm --prefix frontend install

if [[ -n "${CODESPACE_NAME:-}" && -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]]; then
  printf 'VITE_API_URL=https://%s-8000.%s\n' "$CODESPACE_NAME" "$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN" > frontend/.env.local
  echo "==> Configured Codespaces API forwarding"
fi

echo "==> Starting ForgeSight API on port 8000"
(cd backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000) &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT

echo "==> Starting ForgeSight dashboard on port 5173"
cd frontend
npm run dev -- --host 0.0.0.0
