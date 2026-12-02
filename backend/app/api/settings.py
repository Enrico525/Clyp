"""Configurações desta máquina: endereços dos motores, pasta de armazenamento e modelos padrão."""

import asyncio

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.auth import User, current_user
from app.core.config import EDITABLE, MachineSettings, save_machine, settings
from app.providers.base import ProviderError
from app.providers.registry import comfyui, ollama, speaches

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
    llm, speech, ckpt, voices = await asyncio.gather(
        _safe(ollama.list_models()),
        _safe(speaches.installed_models()),
        _safe(comfyui.list_checkpoints()),
        _safe(speaches.voices(settings.tts_model)),
    )
    return {"llm": llm, "speech": speech, "checkpoints": ckpt, "voices": voices}


class DownloadIn(BaseModel):
    model_id: str = Field(pattern=r"^[\w.-]+/[\w.-]+$", max_length=200)


@router.post("/speech-models")
async def download_speech_model(body: DownloadIn, _: User = Depends(current_user)):
    try:
        await speaches.download_model(body.model_id)
    except ProviderError as e:
        raise HTTPException(503, str(e)) from e
    return {"ok": True, "model_id": body.model_id}
