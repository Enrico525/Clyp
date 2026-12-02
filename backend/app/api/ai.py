"""Tarefas de IA de um projeto: transcrição/legendas, narração e imagem. Cada chamada vira um job."""

import logging
import shutil
from datetime import datetime
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.auth import User, current_user
from app.core.config import settings
from app.providers.base import ProviderError
from app.providers.registry import comfyui, free_gpu_for_images, get_image, get_stt, tts_defaults
from app.services import files, jobs
from app.services.db import get_one
from app.services.media import to_wav16k
from app.services.subtitles import to_srt, to_vtt

router = APIRouter(prefix="/api/projects/{project_id}/ai", tags=["ai"])
log = logging.getLogger("clyp.ai")

# Resoluções nativas do SDXL (~1 megapixel) por proporção do projeto.
SDXL_SIZES = {"16:9": (1344, 768), "9:16": (768, 1344), "1:1": (1024, 1024), "4:5": (896, 1120)}


def _stamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


async def _run(user: User, kind: str, input_: dict, project_id: str, work):
    """Registra o job, executa e grava sucesso/erro. Erro de provedor vira 503 com a mensagem real."""
    job = await jobs.start(user, kind, input_, project_id)
    try:
        output = await work()
    except ProviderError as e:
        await jobs.finish(user, job["id"], error=str(e))
        raise HTTPException(503, str(e)) from e
    except HTTPException as e:
        await jobs.finish(user, job["id"], error=str(e.detail))
        raise
    except Exception as e:
        log.exception("falha inesperada no job", extra={"extra_fields": {"kind": kind}})
        await jobs.finish(user, job["id"], error=f"{type(e).__name__}: {e}")
        raise
    await jobs.finish(user, job["id"], output=output)
    return {"job_id": job["id"], **output}


class TranscribeIn(BaseModel):
    file: str = Field(min_length=1, max_length=300)
    folder: str = "uploads"
    language: str | None = Field(default="pt", max_length=10)


@router.post("/transcribe")
async def transcribe(project_id: UUID, body: TranscribeIn, user: User = Depends(current_user)):
    pid = str(project_id)
    await get_one(user, "projects", pid)
    src = files.resolve(pid, body.folder, body.file)
    if files.kind_of(src.name) not in ("video", "audio"):
        raise HTTPException(415, "Transcrição aceita só vídeo ou áudio")

    async def work():
        wav = await to_wav16k(src)
        try:
            t = await get_stt().transcribe(wav, settings.stt_model, body.language)
        finally:
            shutil.rmtree(wav.parent, ignore_errors=True)
        stem = Path(src.name).stem
        srt = files.save_bytes(pid, "generated", f"{stem}.srt", to_srt(t.segments).encode("utf-8"))
        files.save_bytes(pid, "generated", f"{stem}.vtt", to_vtt(t.segments).encode("utf-8"))
        files.save_bytes(pid, "generated", f"{stem}.txt", t.text.encode("utf-8"))
        return {
            "text": t.text, "language": t.language, "srt": srt.name,
            "segments": [{"start": s.start, "end": s.end, "text": s.text} for s in t.segments],
        }

    return await _run(user, "transcribe", {"file": src.name, "model": settings.stt_model}, pid, work)


class SpeechIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    voice: str | None = Field(default=None, max_length=100)
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


@router.post("/speech")
async def speech(project_id: UUID, body: SpeechIn, user: User = Depends(current_user)):
    pid = str(project_id)
    await get_one(user, "projects", pid)
    tts, model, default_voice = tts_defaults()
    voice = body.voice or default_voice

    async def work():
        await comfyui.free_memory()  # com o SDXL na VRAM, o motor de voz trava esperando memória
        audio = await tts.synthesize(body.text, model, voice, body.speed)
        if not audio:
            raise ProviderError("TTS devolveu áudio vazio")
        info = files.save_bytes(pid, "audio", f"narracao-{_stamp()}.wav", audio)
        return {"file": info.name, "folder": "audio", "voice": voice}

    input_ = {"provider": settings.tts_provider, "voice": voice, "chars": len(body.text), "model": model}
    return await _run(user, "tts", input_, pid, work)


class ImageIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)
    negative: str = Field(default="blurry, low quality, watermark, text, deformed", max_length=1000)
    seed: int | None = Field(default=None, ge=0, le=2**32 - 1)


@router.post("/image")
async def image(project_id: UUID, body: ImageIn, user: User = Depends(current_user)):
    pid = str(project_id)
    project = await get_one(user, "projects", pid)
    width, height = SDXL_SIZES[project["aspect_ratio"]]

    async def work():
        await free_gpu_for_images()  # LLM, voz e SDXL não cabem juntos em 12 GB
        png = await get_image().generate(body.prompt, settings.image_checkpoint, width, height, body.negative, body.seed)
        info = files.save_bytes(pid, "generated", f"imagem-{_stamp()}.png", png)
        await comfyui.free_memory()
        return {"file": info.name, "folder": "generated", "width": width, "height": height}

    input_ = {"prompt": body.prompt[:500], "checkpoint": settings.image_checkpoint, "size": [width, height]}
    return await _run(user, "image", input_, pid, work)
