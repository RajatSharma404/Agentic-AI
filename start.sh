#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

echo "Checking Ollama service..."
if ! curl -sf "http://localhost:11434/api/tags" >/dev/null; then
  echo "Please start Ollama first: ollama serve"
  exit 1
fi

echo "Checking model qwen2.5-coder:7b..."
if ! curl -s "http://localhost:11434/api/tags" | grep -q "qwen2.5-coder:7b"; then
  echo "Model not found locally. Pulling qwen2.5-coder:7b..."
  ollama pull qwen2.5-coder:7b
fi

echo "Installing Python requirements..."
pip install -r backend/requirements.txt

echo "Starting backend on http://localhost:8000"
(
  sleep 2
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:8000" >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then
    open "http://localhost:8000" >/dev/null 2>&1 || true
  fi
) &

cd backend
uvicorn main:app --reload --port 8000
