import platform
import shutil
import subprocess
from typing import Literal

import psutil
from pydantic import BaseModel

Profile = Literal["gpu", "cpu"]
MIN_GPU_VRAM_MB = 12_000  # abaixo disso, vídeo local não cabe; usa perfil cpu + motores remotos


class Gpu(BaseModel):
    name: str
    vram_total_mb: int
    vram_used_mb: int
    driver: str


class Hardware(BaseModel):
    os: str
    cpu: str
    cpu_threads: int
    ram_gb: float
    gpus: list[Gpu]
    profile: Profile


def parse_nvidia_smi(output: str) -> list[Gpu]:
    gpus = []
    for line in output.strip().splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) != 4:
            continue
        name, total, used, driver = parts
        gpus.append(Gpu(name=name, vram_total_mb=int(total), vram_used_mb=int(used), driver=driver))
    return gpus


def pick_profile(gpus: list[Gpu]) -> Profile:
    return "gpu" if any(g.vram_total_mb >= MIN_GPU_VRAM_MB for g in gpus) else "cpu"


def _nvidia_gpus() -> list[Gpu]:
    exe = shutil.which("nvidia-smi")
    if not exe:
        return []
    try:
        out = subprocess.run(
            [exe, "--query-gpu=name,memory.total,memory.used,driver_version", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=10, check=True,
        ).stdout
    except (subprocess.SubprocessError, OSError):
        return []
    return parse_nvidia_smi(out)


def _cpu_name() -> str:
    if platform.system() == "Windows":
        try:
            import winreg

            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0") as k:
                return str(winreg.QueryValueEx(k, "ProcessorNameString")[0]).strip()
        except OSError:
            pass
    return platform.processor() or platform.machine()


def detect() -> Hardware:
    gpus = _nvidia_gpus()
    return Hardware(
        os=f"{platform.system()} {platform.release()}",
        cpu=_cpu_name(),
        cpu_threads=psutil.cpu_count() or 0,
        ram_gb=round(psutil.virtual_memory().total / 1024**3, 1),
        gpus=gpus,
        profile=pick_profile(gpus),
    )
