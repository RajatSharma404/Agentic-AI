@echo off
setlocal

cd /d "%~dp0"

echo Checking Ollama service...
curl -s http://localhost:11434/api/tags >nul 2>nul
if errorlevel 1 (
  echo Please start Ollama first: ollama serve
  exit /b 1
)

echo Checking model qwen2.5-coder:7b...
set MODEL_FOUND=
for /f "delims=" %%A in ('curl -s http://localhost:11434/api/tags ^| findstr /C:"qwen2.5-coder:7b"') do set MODEL_FOUND=1
if not defined MODEL_FOUND (
  echo Model not found locally. Pulling qwen2.5-coder:7b...
  ollama pull qwen2.5-coder:7b
)

echo Installing Python requirements...
pip install -r backend\requirements.txt

echo Starting backend on http://localhost:8000
start "" http://localhost:8000

cd backend
uvicorn main:app --reload --port 8000
