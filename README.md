# Local Agentic AI (Ollama + FastAPI)

A fully local Agentic AI web app that runs on your machine with no external API keys.

## Prerequisites

- Python 3.10+
- Ollama installed and available in PATH

## Setup (3 commands)

```bash
cd local-agent
pip install -r backend/requirements.txt
cd backend && uvicorn main:app --port 8000
```

Open http://localhost:8000 in your browser.

Alternative startup scripts:

- Windows: `start.bat`
- Linux/macOS: `bash start.sh`

## Change the Model

Edit the `MODEL` variable in `backend/agent.py`:

```python
MODEL = "qwen2.5-coder:7b"
```

You can set it to any local model available in Ollama.

## Agent Tools

The agent can use these tools:

- `search_web(query)`
- `run_code(code)`
- `read_file(path)`
- `write_file(path, content)` (agent protocol input: `path|content`)
- `list_files(directory)`
- `get_system_info()`

## Add a New Tool

1. Create a new file in `backend/tools/`, for example `math_tool.py`.
2. Implement your function with `try/except` and return text output.
3. Export it from `backend/tools/__init__.py`.
4. Import it in `backend/agent.py`.
5. Add it to `TOOL_MAP` in `backend/agent.py`.
6. Add usage instructions to `SYSTEM_PROMPT` in `backend/agent.py` so the model knows the `TOOL:` and `INPUT:` format.
7. Restart the FastAPI server.

## Notes

- Frontend is plain HTML/CSS/JS (no npm/build step).
- Ollama status and local model list are shown in the header.
- Conversations are stored in local SQLite (`backend/conversations.db`).
