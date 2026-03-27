import platform

import psutil


def _format_gb(value_bytes: int) -> str:
    return f"{value_bytes / (1024 ** 3):.2f} GB"


def get_system_info() -> str:
    try:
        vm = psutil.virtual_memory()
        disk = psutil.disk_usage("/")
        return (
            f"OS: {platform.system()} {platform.release()}\n"
            f"CPU Cores: {psutil.cpu_count(logical=True)}\n"
            f"RAM Total: {_format_gb(vm.total)}\n"
            f"RAM Free: {_format_gb(vm.available)}\n"
            f"Disk Free: {_format_gb(disk.free)}\n"
            f"Python: {platform.python_version()}"
        )
    except Exception as exc:
        return f"System info error: {exc}"
