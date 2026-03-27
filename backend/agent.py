from __future__ import annotations

import re
import time
from typing import Any

import requests

from tools import (
    get_system_info,
    list_files,
    read_file,
    run_code,
    search_web,
    write_file,
    tool_save_job,
    tool_get_profile,
)

MODEL = "qwen2.5-coder:7b"
OLLAMA_CHAT_URL = "http://localhost:11434/api/chat"
MAX_ITERATIONS = 10

SYSTEM_PROMPT = """You are a local AI agent that acts as a Job Hunting & Career Strategist, but can also use general tools.

Available tools and exact format:
- TOOL: search_web
  INPUT: <query text>
- TOOL: run_code
  INPUT: <python code>
- TOOL: read_file
  INPUT: <file path>
- TOOL: write_file
  INPUT: <path>|<content>
- TOOL: list_files
  INPUT: <directory path>
- TOOL: get_system_info
  INPUT: none
- TOOL: get_profile
  INPUT: none
- TOOL: save_job
  INPUT: <json object with keys: title, company, location, description, salary, url>

Rules:
1) If a tool is needed, respond ONLY in this format:
TOOL: <tool_name>
INPUT: <tool_input>
2) Use exactly one tool per response.
3) After you receive a tool result, decide next action.
4) When you can answer the user directly, do NOT use TOOL prefix. Return a clear final answer.
5) If the user asks about their profile or preferences, use get_profile.
6) If the user asks to find or save a job, use search_web to find it, and then save_job to save it to their job tracker.
"""

TOOL_MAP = {
    "search_web": lambda x: search_web(x),
    "run_code": lambda x: run_code(x),
    "read_file": lambda x: read_file(x),
    "write_file": lambda x: _run_write_file(x),
    "list_files": lambda x: list_files(x),
    "get_system_info": lambda x: get_system_info(),
    "get_profile": lambda x: tool_get_profile(),
    "save_job": lambda x: tool_save_job(x),
}


def _run_write_file(raw_input: str) -> str:
    if "|" not in raw_input:
        return "Write error: INPUT for write_file must be '<path>|<content>'."
    path, content = raw_input.split("|", 1)
    return write_file(path.strip(), content)


def _call_ollama(messages: list[dict[str, str]], model: str) -> str:
    max_attempts = 3
    for attempt in range(1, max_attempts + 1):
        try:
            response = requests.post(
                OLLAMA_CHAT_URL,
                json={"model": model, "messages": messages, "stream": False},
                timeout=120,
            )

            if response.status_code == 429:
                if attempt < max_attempts:
                    time.sleep(1.2 * attempt)
                    continue
                raise RuntimeError(
                    "Ollama is busy and returned HTTP 429 (Too Many Requests). "
                    "Please wait a few seconds and try again. "
                    "If this keeps happening, reduce concurrent requests or restart Ollama."
                )

            response.raise_for_status()
            payload = response.json()
            return (payload.get("message") or {}).get("content", "").strip()
        except requests.exceptions.HTTPError as exc:
            raise RuntimeError(
                "Ollama returned an HTTP error. "
                f"Status: {response.status_code}. Details: {exc}"
            ) from exc
        except requests.exceptions.RequestException as exc:
            if attempt < max_attempts:
                time.sleep(0.8 * attempt)
                continue
            raise RuntimeError(
                "Could not connect to Ollama. Please make sure Ollama is running "
                "(try: 'ollama serve') and the model is available locally. "
                f"Details: {exc}"
            ) from exc
        except Exception as exc:
            raise RuntimeError(f"Unexpected Ollama error: {exc}") from exc

    raise RuntimeError("Failed to contact Ollama after multiple retry attempts.")


def _parse_tool_call(text: str) -> tuple[str, str] | None:
    tool_match = re.search(r"^TOOL:\s*(.+)$", text, flags=re.IGNORECASE | re.MULTILINE)
    input_match = re.search(r"^INPUT:\s*([\s\S]*)$", text, flags=re.IGNORECASE | re.MULTILINE)
    if not tool_match or not input_match:
        return None

    tool_name = tool_match.group(1).strip()
    tool_input = input_match.group(1).strip()
    return tool_name, tool_input


def run_agent(message: str, history: list[dict[str, str]] | None = None, model: str | None = None) -> dict[str, Any]:
    steps: list[dict[str, str]] = []
    chosen_model = model or MODEL

    messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    if history:
        for item in history:
            role = item.get("role", "user")
            content = item.get("content", "")
            if role in {"user", "assistant"} and content:
                messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": message})

    try:
        for _ in range(MAX_ITERATIONS):
            reply = _call_ollama(messages, chosen_model)
            parsed = _parse_tool_call(reply)

            if not parsed:
                return {"answer": reply or "I could not generate a response.", "steps": steps}

            tool_name, tool_input = parsed
            tool_fn = TOOL_MAP.get(tool_name)
            if not tool_fn:
                tool_result = f"Tool error: unknown tool '{tool_name}'."
            else:
                tool_result = tool_fn(tool_input)

            steps.append({"tool": tool_name, "input": tool_input, "result": tool_result})
            messages.append({"role": "assistant", "content": reply})
            messages.append(
                {
                    "role": "user",
                    "content": f"Tool result for {tool_name}:\n{tool_result}\nNow continue.",
                }
            )

        return {
            "answer": "Stopped after max tool iterations (10). Please refine your request.",
            "steps": steps,
        }
    except RuntimeError as exc:
        return {"answer": str(exc), "steps": steps}
    except Exception as exc:
        return {"answer": f"Agent error: {exc}", "steps": steps}
