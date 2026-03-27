from pathlib import Path
from typing import Any

import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from agent import MODEL, run_agent
from database import (
    delete_conversation,
    get_all_conversations,
    get_conversation,
    save_conversation,
    update_conversation,
    get_user_profile,
    update_user_profile,
    get_all_jobs,
    add_job,
    update_job_status,
)

app = FastAPI(title="Local Agentic AI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FRONTEND_DIR = (Path(__file__).resolve().parent.parent / "frontend").resolve()
INDEX_FILE = FRONTEND_DIR / "index.html"
OLLAMA_TAGS_URL = "http://localhost:11434/api/tags"

if FRONTEND_DIR.exists():
    app.mount("/frontend", StaticFiles(directory=str(FRONTEND_DIR)), name="frontend")


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    history: list[dict[str, str]] = Field(default_factory=list)
    model: str | None = None


class ConversationRequest(BaseModel):
    title: str = Field(default="Untitled Chat")
    messages: list[dict[str, Any]] = Field(default_factory=list)


class ProfileRequest(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    headline: str | None = None
    summary: str | None = None
    desired_roles: list[str] | None = None
    desired_locations: list[str] | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    skills: list[str] | None = None
    master_resume_path: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None


class JobRequest(BaseModel):
    title: str
    company: str
    location: str | None = None
    description: str | None = None
    requirements: str | None = None
    salary_range: str | None = None
    job_type: str | None = None
    source_platform: str | None = None
    source_url: str | None = None
    compatibility_score: float | None = None


class JobStatusUpdate(BaseModel):
    status: str


@app.get("/")
def serve_index() -> FileResponse:
    if not INDEX_FILE.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found")
    return FileResponse(INDEX_FILE)


@app.get("/favicon.ico", include_in_schema=False)
def favicon() -> Response:
    return Response(status_code=204)


@app.get("/style.css")
def serve_style() -> FileResponse:
    style_file = FRONTEND_DIR / "style.css"
    if not style_file.exists():
        raise HTTPException(status_code=404, detail="style.css not found")
    return FileResponse(style_file)


@app.get("/app.js")
def serve_app_js() -> FileResponse:
    app_js_file = FRONTEND_DIR / "app.js"
    if not app_js_file.exists():
        raise HTTPException(status_code=404, detail="app.js not found")
    return FileResponse(app_js_file)


@app.get("/health")
def health() -> dict[str, str]:
    status = "disconnected"
    try:
        res = requests.get(OLLAMA_TAGS_URL, timeout=4)
        if res.ok:
            status = "connected"
    except Exception:
        status = "disconnected"

    return {"status": "ok", "model": MODEL, "ollama": status}


@app.get("/models")
def models() -> dict[str, Any]:
    try:
        res = requests.get(OLLAMA_TAGS_URL, timeout=8)
        res.raise_for_status()
        return res.json()
    except requests.exceptions.RequestException as exc:
        return {"models": [], "error": f"Unable to reach Ollama: {exc}"}


@app.post("/chat")
def chat(payload: ChatRequest) -> dict[str, Any]:
    result = run_agent(payload.message, payload.history, payload.model)
    return {"answer": result.get("answer", ""), "steps": result.get("steps", [])}


@app.get("/conversations")
def list_conversations() -> list[dict[str, Any]]:
    try:
        return get_all_conversations()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/conversations/{conversation_id}")
def read_conversation(conversation_id: int) -> dict[str, Any]:
    try:
        item = get_conversation(conversation_id)
        if not item:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return item
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/conversations")
def create_conversation(payload: ConversationRequest) -> dict[str, Any]:
    try:
        conv_id = save_conversation(payload.title, payload.messages)
        return {"id": conv_id, "status": "saved"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.delete("/conversations/{conversation_id}")
def remove_conversation(conversation_id: int) -> dict[str, Any]:
    try:
        deleted = delete_conversation(conversation_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return {"status": "deleted"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.put("/conversations/{conversation_id}")
def edit_conversation(conversation_id: int, payload: ConversationRequest) -> dict[str, Any]:
    try:
        updated = update_conversation(conversation_id, payload.title, payload.messages)
        if not updated:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return {"status": "updated"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# --- JOB HUNTING AI ENDPOINTS ---

@app.get("/profile")
def read_profile() -> dict[str, Any]:
    try:
        return get_user_profile()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.put("/profile")
def edit_profile(payload: ProfileRequest) -> dict[str, Any]:
    try:
        data = payload.dict(exclude_unset=True)
        updated = update_user_profile(data)
        if not updated:
            raise HTTPException(status_code=400, detail="Failed to update profile")
        return {"status": "updated"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/jobs")
def list_jobs() -> list[dict[str, Any]]:
    try:
        return get_all_jobs()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/jobs")
def create_job(payload: JobRequest) -> dict[str, Any]:
    try:
        data = payload.dict(exclude_unset=True)
        job_id = add_job(data)
        return {"id": job_id, "status": "added"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.put("/jobs/{job_id}/status")
def change_job_status(job_id: int, payload: JobStatusUpdate) -> dict[str, Any]:
    try:
        updated = update_job_status(job_id, payload.status)
        if not updated:
            raise HTTPException(status_code=404, detail="Job not found")
        return {"status": "updated"}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
