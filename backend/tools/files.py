from pathlib import Path


def read_file(path: str) -> str:
    try:
        target = Path(path).expanduser().resolve()
        if not target.exists():
            return f"Read error: file not found -> {target}"
        if not target.is_file():
            return f"Read error: not a file -> {target}"
        return target.read_text(encoding="utf-8")
    except Exception as exc:
        return f"Read error: {exc}"


def write_file(path: str, content: str) -> str:
    try:
        target = Path(path).expanduser().resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content or "", encoding="utf-8")
        return f"Wrote file successfully: {target}"
    except Exception as exc:
        return f"Write error: {exc}"


def list_files(directory: str) -> str:
    try:
        target = Path(directory).expanduser().resolve()
        if not target.exists():
            return f"List error: directory not found -> {target}"
        if not target.is_dir():
            return f"List error: not a directory -> {target}"

        entries = sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
        if not entries:
            return f"No files found in {target}"

        lines = []
        for item in entries:
            suffix = "/" if item.is_dir() else ""
            lines.append(f"{item.name}{suffix}")
        return "\n".join(lines)
    except Exception as exc:
        return f"List error: {exc}"
