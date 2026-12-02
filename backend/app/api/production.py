"""Produção: criação automática, timeline (editor), regenerar cena, renderizar, acompanhar e cancelar."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.auth import User, current_user
from app.services import pipeline, timeline
from app.services.db import get_one
from app.services.timeline import Timeline

router = APIRouter(prefix="/api/projects/{project_id}", tags=["production"])


class AutoIn(BaseModel):
    request: str = Field(min_length=5, max_length=4000)
    seconds: int = Field(default=60, ge=10, le=300)
    voice: str | None = Field(default=None, max_length=100)
    replan: bool = True  # False = reprocessar: mantém roteiro e mídias prontas, gera só o que falta


@router.post("/auto", status_code=202)
async def auto(project_id: UUID, body: AutoIn, user: User = Depends(current_user)):
    pid = str(project_id)
    project = await get_one(user, "projects", pid)
    run = await pipeline.start(
        pid, user, "auto_video", {"request": body.request[:500], "seconds": body.seconds, "replan": body.replan},
        pipeline.auto_body(body.request, body.seconds, body.voice, project["aspect_ratio"], body.replan),
    )
    return run.public()


@router.get("/run")
async def run_status(project_id: UUID, user: User = Depends(current_user)):
    pid = str(project_id)
    run = pipeline.get(pid)
    if not run:
        return None
    if run.user.id != user.id:
        raise HTTPException(404, "Não encontrado")
    run.user = user  # token novo: a execução continua gravando no Supabase após 1 h
    return run.public()


@router.post("/run/cancel")
async def run_cancel(project_id: UUID, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    if not await pipeline.cancel(str(project_id)):
        raise HTTPException(409, "Nada em andamento")
    return {"ok": True}


@router.get("/timeline")
async def get_timeline(project_id: UUID, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    t = timeline.load(str(project_id))
    return t.model_dump() | {"total_duration": timeline.total_duration(t)} if t else None


@router.put("/timeline")
async def put_timeline(project_id: UUID, body: Timeline, user: User = Depends(current_user)):
    pid = str(project_id)
    await get_one(user, "projects", pid)
    run = pipeline.get(pid)
    if run and run.status == "running":
        raise HTTPException(409, "Espere a produção em andamento terminar para salvar")
    old = {s.id: s for s in (timeline.load(pid) or Timeline()).scenes}
    for s in body.scenes:
        prev = old.get(s.id)
        # narração editada: o áudio antigo não corresponde mais ao texto (nem às legendas)
        if prev and prev.narration.strip() != s.narration.strip():
            s.audio, s.audio_duration = None, None
        # mídia só pode apontar para o que o servidor já registrou nessa cena
        if not prev:
            s.image, s.audio, s.audio_duration = None, None, None
        else:
            s.image = prev.image if s.image else None
            if s.audio:
                s.audio, s.audio_duration = prev.audio, prev.audio_duration
    timeline.save(pid, body)
    return body.model_dump() | {"total_duration": timeline.total_duration(body)}


class RegenIn(BaseModel):
    what: Literal["image", "narration", "both"]


@router.post("/scenes/{scene_id}/regenerate", status_code=202)
async def regenerate(project_id: UUID, scene_id: str, body: RegenIn, user: User = Depends(current_user)):
    pid = str(project_id)
    project = await get_one(user, "projects", pid)
    run = await pipeline.start(pid, user, "regenerate_scene", {"scene": scene_id, "what": body.what},
                               pipeline.scene_body(scene_id, body.what, project["aspect_ratio"]))
    return run.public()


@router.post("/render", status_code=202)
async def render(project_id: UUID, user: User = Depends(current_user)):
    pid = str(project_id)
    project = await get_one(user, "projects", pid)
    run = await pipeline.start(pid, user, "render", {}, pipeline.render_body(project["aspect_ratio"]))
    return run.public()
