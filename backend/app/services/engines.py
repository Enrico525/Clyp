"""Sobe/derruba os motores de IA (Ollama, ...) via docker compose."""

import asyncio
import os
import shutil
import subprocess

from pydantic import BaseModel

from app.core.config import settings
from app.services.hardware import Profile

PROJECT = "clyp"


class EngineResult(BaseModel):
    ok: bool
    output: str


async def _compose(*args: str, timeout: float = 900) -> EngineResult:
    docker = shutil.which("docker")
    if not docker:
        return EngineResult(ok=False, output="Docker não encontrado. Instale o Docker Desktop.")
    if not settings.compose_file.exists():
        return EngineResult(ok=False, output=f"Arquivo compose não encontrado: {settings.compose_file}")
    # subprocess em thread: o loop do uvicorn --reload no Windows não suporta asyncio.create_subprocess_exec.
    try:
        proc = await asyncio.to_thread(
            subprocess.run,
            [docker, "compose", "-p", PROJECT, "-f", str(settings.compose_file), *args],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout,
            env={**os.environ, "CLYP_VOICESTUDIO_KEY": settings.voicestudio_key},
        )
    except subprocess.TimeoutExpired:
        return EngineResult(ok=False, output=f"docker compose excedeu {timeout:.0f}s")
    except OSError as e:
        return EngineResult(ok=False, output=str(e))
    return EngineResult(ok=proc.returncode == 0, output=proc.stdout.decode(errors="replace")[-4000:])


async def up(profile: Profile) -> EngineResult:
    # --quiet-pull: sem isso o progresso do download enche o log e esconde o erro real.
    return await _compose("--profile", profile, "up", "-d", "--quiet-pull")


async def down() -> EngineResult:
    return await _compose("--profile", "gpu", "--profile", "cpu", "down")


async def status() -> EngineResult:
    return await _compose("ps", "--format", "json")
