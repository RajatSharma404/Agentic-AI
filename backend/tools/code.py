import subprocess
import tempfile
from pathlib import Path


def run_code(code: str) -> str:
    """Execute Python code in an isolated temp file with timeout."""
    try:
        code = code or ""
        with tempfile.TemporaryDirectory() as tmp_dir:
            file_path = Path(tmp_dir) / "snippet.py"
            file_path.write_text(code, encoding="utf-8")

            completed = subprocess.run(
                ["python", str(file_path)],
                capture_output=True,
                text=True,
                timeout=15,
            )

            stdout = completed.stdout.strip()
            stderr = completed.stderr.strip()

            if stdout and stderr:
                return f"STDOUT:\n{stdout}\n\nSTDERR:\n{stderr}"
            if stdout:
                return stdout
            if stderr:
                return stderr
            return "Code executed successfully with no output."
    except subprocess.TimeoutExpired:
        return "Code execution timed out after 15 seconds."
    except Exception as exc:
        return f"Code execution error: {exc}"
