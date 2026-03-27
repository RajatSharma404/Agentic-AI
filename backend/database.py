import json
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

DB_PATH = Path(__file__).resolve().parent / "conversations.db"


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    try:
        with _get_conn() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    messages_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS user_profile (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    name TEXT, email TEXT, phone TEXT, location TEXT,
                    headline TEXT, summary TEXT,
                    desired_roles TEXT,
                    desired_locations TEXT,
                    salary_min INTEGER, salary_max INTEGER,
                    skills TEXT,
                    master_resume_path TEXT,
                    linkedin_url TEXT, github_url TEXT, portfolio_url TEXT,
                    created_at TEXT, updated_at TEXT
                )
                """
            )
            conn.execute(
                "INSERT OR IGNORE INTO user_profile (id, name, created_at, updated_at) VALUES (1, 'Guest User', ?, ?)",
                (datetime.utcnow().isoformat(), datetime.utcnow().isoformat())
            )
            
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT, company TEXT, location TEXT,
                    description TEXT, requirements TEXT,
                    salary_range TEXT, job_type TEXT,
                    source_platform TEXT, source_url TEXT,
                    compatibility_score REAL,
                    status TEXT DEFAULT 'discovered',
                    discovered_at TEXT, expires_at TEXT
                )
                """
            )
    except Exception as exc:
        print(f"DB Init Error: {exc}")
        # Keep startup resilient; individual operations still report errors.
        pass


def save_conversation(title: str, messages: list[dict[str, Any]]) -> int:
    try:
        payload = json.dumps(messages, ensure_ascii=False)
        created_at = datetime.utcnow().isoformat()
        with _get_conn() as conn:
            cursor = conn.execute(
                "INSERT INTO conversations(title, messages_json, created_at) VALUES (?, ?, ?)",
                (title.strip() or "Untitled Chat", payload, created_at),
            )
            return int(cursor.lastrowid)
    except Exception as exc:
        raise RuntimeError(f"Failed to save conversation: {exc}") from exc


def get_all_conversations() -> list[dict[str, Any]]:
    try:
        with _get_conn() as conn:
            rows = conn.execute(
                "SELECT id, title, created_at FROM conversations ORDER BY id DESC"
            ).fetchall()
        return [dict(row) for row in rows]
    except Exception as exc:
        raise RuntimeError(f"Failed to load conversations: {exc}") from exc


def get_conversation(conversation_id: int) -> dict[str, Any] | None:
    try:
        with _get_conn() as conn:
            row = conn.execute(
                "SELECT id, title, messages_json, created_at FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
        if not row:
            return None

        data = dict(row)
        data["messages"] = json.loads(data.pop("messages_json"))
        return data
    except Exception as exc:
        raise RuntimeError(f"Failed to get conversation: {exc}") from exc


def delete_conversation(conversation_id: int) -> bool:
    try:
        with _get_conn() as conn:
            cursor = conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
            return cursor.rowcount > 0
    except Exception as exc:
        raise RuntimeError(f"Failed to delete conversation: {exc}") from exc


def update_conversation(conversation_id: int, title: str, messages: list[dict[str, Any]]) -> bool:
    try:
        payload = json.dumps(messages, ensure_ascii=False)
        with _get_conn() as conn:
            cursor = conn.execute(
                "UPDATE conversations SET title = ?, messages_json = ? WHERE id = ?",
                (title.strip() or "Untitled Chat", payload, conversation_id),
            )
            return cursor.rowcount > 0
    except Exception as exc:
        raise RuntimeError(f"Failed to update conversation: {exc}") from exc


def get_user_profile() -> dict[str, Any]:
    try:
        with _get_conn() as conn:
            row = conn.execute("SELECT * FROM user_profile WHERE id = 1").fetchone()
            if not row:
                return {}
            
            data = dict(row)
            # parse json fields
            for field in ["desired_roles", "desired_locations", "skills"]:
                if data.get(field):
                    try:
                        data[field] = json.loads(data[field])
                    except:
                        data[field] = []
                else:
                    data[field] = []
            return data
    except Exception as exc:
        raise RuntimeError(f"Failed to get profile: {exc}") from exc


def update_user_profile(profile_data: dict[str, Any]) -> bool:
    try:
        for field in ["desired_roles", "desired_locations", "skills"]:
            if field in profile_data and isinstance(profile_data[field], list):
                profile_data[field] = json.dumps(profile_data[field], ensure_ascii=False)
                
        profile_data["updated_at"] = datetime.utcnow().isoformat()
        
        # Build dynamic update query
        allowed_fields = [
            "name", "email", "phone", "location", "headline", "summary", 
            "desired_roles", "desired_locations", "salary_min", "salary_max", 
            "skills", "master_resume_path", "linkedin_url", "github_url", "portfolio_url", "updated_at"
        ]
        
        update_fields = [f for f in allowed_fields if f in profile_data]
        if not update_fields:
            return False
            
        set_clause = ", ".join([f"{f} = ?" for f in update_fields])
        values = [profile_data[f] for f in update_fields]
        
        with _get_conn() as conn:
            cursor = conn.execute(
                f"UPDATE user_profile SET {set_clause} WHERE id = 1",
                tuple(values)
            )
            return cursor.rowcount > 0
    except Exception as exc:
        raise RuntimeError(f"Failed to update profile: {exc}") from exc


def get_all_jobs() -> list[dict[str, Any]]:
    try:
        with _get_conn() as conn:
            rows = conn.execute("SELECT * FROM jobs ORDER BY compatibility_score DESC, id DESC").fetchall()
            return [dict(row) for row in rows]
    except Exception as exc:
        raise RuntimeError(f"Failed to load jobs: {exc}") from exc


def add_job(job_data: dict[str, Any]) -> int:
    try:
        job_data["discovered_at"] = job_data.get("discovered_at", datetime.utcnow().isoformat())
        job_data["status"] = job_data.get("status", "discovered")
        
        allowed_fields = [
            "title", "company", "location", "description", "requirements",
            "salary_range", "job_type", "source_platform", "source_url",
            "compatibility_score", "status", "discovered_at", "expires_at"
        ]
        
        insert_fields = [f for f in allowed_fields if f in job_data]
        columns = ", ".join(insert_fields)
        placeholders = ", ".join(["?" for _ in insert_fields])
        values = tuple([job_data[f] for f in insert_fields])
        
        with _get_conn() as conn:
            cursor = conn.execute(
                f"INSERT INTO jobs ({columns}) VALUES ({placeholders})",
                values
            )
            return int(cursor.lastrowid)
    except Exception as exc:
        raise RuntimeError(f"Failed to add job: {exc}") from exc


def update_job_status(job_id: int, status: str) -> bool:
    try:
        with _get_conn() as conn:
            cursor = conn.execute(
                "UPDATE jobs SET status = ? WHERE id = ?",
                (status, job_id)
            )
            return cursor.rowcount > 0
    except Exception as exc:
        raise RuntimeError(f"Failed to update job status: {exc}") from exc


init_db()
