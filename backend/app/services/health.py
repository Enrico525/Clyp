import asyncio
import shutil
import subprocess
from typing import Literal

import httpx
from pydantic import BaseModel

from app.core.config import settings

Status = Literal["online", "offline", "not_configured"]


class ServiceStatus(BaseModel):
    name: str
    status: Status
    url: str | None = None
    detail: str = ""


async def _http(name: str, url: str, headers: dict | None = None) -> ServiceStatus:
    try:
        async with httpx.AsyncClient(timeout=3) as c:
            r = await c.get(url, headers=headers)
        if r.status_code < 400:
            return ServiceStatus(name=name, status="online", url=url, detail=r.text[:200])
        return ServiceStatus(name=name, status="offline", url=url, detail=f"HTTP {r.status_code}")
    except httpx.HTTPError as e:
        return ServiceStatus(name=name, status="offline", url=url, detail=type(e).__name__)


async def _ffmpeg() -> ServiceStatus:
    exe = shutil.which(settings.ffmpeg_path)
    if not exe:
        return ServiceStatus(name="ffmpeg", status="offline", detail=f"'{settings.ffmpeg_path}' não encontrado")
    # subprocess em thread: o loop do uvicorn --reload no Windows não suporta asyncio.create_subprocess_exec.
    try:
        proc = await asyncio.to_thread(
            subprocess.run, [exe, "-hide_banner", "-version"], capture_output=True, text=True, timeout=10
        )
    except (subprocess.SubprocessError, OSError) as e:
        return ServiceStatus(name="ffmpeg", status="offline", detail=str(e))
    first = proc.stdout.splitlines()[0] if proc.stdout else ""
    return ServiceStatus(name="ffmpeg", status="online" if proc.returncode == 0 else "offline", detail=first)


async def _supabase() -> ServiceStatus:
    if not (settings.supabase_url and settings.supabase_anon_key):
        return ServiceStatus(name="supabase", status="not_configured", detail="Defina CLYP_SUPABASE_URL e CLYP_SUPABASE_ANON_KEY")
    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/health"
    return await _http("supabase", url, headers={"apikey": settings.supabase_anon_key})


async def check_all() -> list[ServiceStatus]:
    return list(await asyncio.gather(
        _http("ollama", f"{settings.ollama_url}/api/version"),
        _http("speech", f"{settings.speech_url}/health"),
        _http("voicestudio", f"{settings.voicestudio_url}/health"),
        _http("comfyui", f"{settings.comfyui_url}/system_stats"),
        _ffmpeg(),
        _supabase(),
    ))
