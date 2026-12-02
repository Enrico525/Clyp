"""Configurações desta máquina: endereços dos motores, pasta de armazenamento e modelos padrão."""

import asyncio
import re
import shutil
import tempfile
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.core.auth import User, current_user
from app.core.config import EDITABLE, MachineSettings, save_machine, settings
from app.providers.base import ProviderError
from app.providers.registry import comfyui, ollama, speaches, voicestudio
from app.services import files
from app.services.media import to_wav16k

MAX_REF_BYTES = 50 * 1024 * 1024

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
async def get_settings(_: User = Depends(current_user)):
    return {k: str(getattr(settings, k)) for k in EDITABLE}


@router.patch("")
async def update_settings(patch: MachineSettings, _: User = Depends(current_user)):
    try:
        save_machine(patch)
    except (ValueError, OSError) as e:
        raise HTTPException(400, f"Configuração inválida: {e}") from e
    return {k: str(getattr(settings, k)) for k in EDITABLE}


async def _safe(coro):
    try:
        return {"ok": True, "items": await coro}
    except ProviderError as e:
        return {"ok": False, "items": [], "error": str(e)}


@router.get("/models")
async def available_models(_: User = Depends(current_user)):
    """O que está instalado em cada motor agora. Motor offline vem com ok=false e o erro."""
    voices_coro = voicestudio.voices() if settings.tts_provider == "voicestudio" else speaches.voices(settings.tts_model)
    llm, speech, ckpt, voices = await asyncio.gather(
        _safe(ollama.list_models()),
        _safe(speaches.installed_models()),
        _safe(comfyui.list_checkpoints()),
        _safe(voices_coro),
    )
    return {"llm": llm, "speech": speech, "checkpoints": ckpt, "voices": voices, "tts_provider": settings.tts_provider}


@router.get("/voices")
async def list_cloned_voices(_: User = Depends(current_user)):
    try:
        return [p for p in await voicestudio.profiles() if p.get("kind") in (None, "clone")]
    except ProviderError as e:
        raise HTTPException(503, str(e)) from e


@router.post("/voices", status_code=201)
async def clone_voice(
    name: str = Form(min_length=1, max_length=80),
    basis: Literal["own_voice", "speaker_permission"] = Form(),
    ref_text: str = Form(default="", max_length=1000),
    file: UploadFile = File(),
    _: User = Depends(current_user),
):
    """Clonagem só com declaração de consentimento: a própria voz ou permissão do dono da voz."""
    if files.kind_of(file.filename or "") not in ("audio", "video"):
        raise HTTPException(415, "Envie um arquivo de áudio (ou vídeo) com a voz")
    work = Path(tempfile.mkdtemp(prefix="clyp-voice-"))
    try:
        src = work / files.safe_name(file.filename or "voz.wav")
        data = await file.read(MAX_REF_BYTES + 1)
        if len(data) > MAX_REF_BYTES:
            raise HTTPException(413, "Gravação grande demais (use 5–20 s de fala)")
        src.write_bytes(data)
        wav = await to_wav16k(src)  # normaliza qualquer formato antes de enviar
        try:
            return await voicestudio.clone(name.strip(), wav, basis, ref_text.strip())
        except ProviderError as e:
            raise HTTPException(503, str(e)) from e
        finally:
            shutil.rmtree(wav.parent, ignore_errors=True)
    finally:
        shutil.rmtree(work, ignore_errors=True)


@router.delete("/voices/{profile_id}", status_code=204)
async def delete_voice(profile_id: str, _: User = Depends(current_user)):
    if not re.fullmatch(r"[\w-]{1,100}", profile_id):
        raise HTTPException(400, "Id inválido")
    try:
        await voicestudio.delete_profile(profile_id)
    except ProviderError as e:
        raise HTTPException(503, str(e)) from e


class DownloadIn(BaseModel):
    model_id: str = Field(pattern=r"^[\w.-]+/[\w.-]+$", max_length=200)


@router.post("/speech-models")
async def download_speech_model(body: DownloadIn, _: User = Depends(current_user)):
    try:
        await speaches.download_model(body.model_id)
    except ProviderError as e:
        raise HTTPException(503, str(e)) from e
    return {"ok": True, "model_id": body.model_id}
