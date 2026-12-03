#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi

if ! .venv/bin/python -c "import fastapi, uvicorn" 2>/dev/null; then
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/python -m pip install -r requirements.txt
fi

PORT="${PORT:-8000}"
echo "Naija AI Translator running at http://127.0.0.1:$PORT"
exec .venv/bin/python -m uvicorn server:app --host 127.0.0.1 --port "$PORT"
