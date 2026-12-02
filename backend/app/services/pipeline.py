"""Execução em segundo plano da produção (automática completa, regenerar cena, renderizar).

Uma execução por projeto. Cada uma é um job no Supabase com progresso e logs. O estado vivo
(etapa, logs recentes) fica em memória para a interface acompanhar por polling.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from fastapi import HTTPException

from app.core.auth import User
from app.core.config import settings
from app.providers.base import ProviderError
from app.providers.registry import comfyui, free_gpu_for_images, get_image, tts_defaults
from app.services import files, jobs, planner, render, timeline
from app.services.timeline import Timeline

log = logging.getLogger("clyp.pipeline")

SDXL_SIZES = {"16:9": (1344, 768), "9:16": (768, 1344), "1:1": (1024, 1024), "4:5": (896, 1120)}
NEGATIVE = "text, letters, watermark, logo, signature, blurry, low quality, deformed, extra limbs"


@dataclass
class Run:
    project_id: str
    kind: str
    user: User  # trocado a cada consulta da interface: o token do Supabase expira em 1 h
    job_id: str = ""
    status: str = "running"  # running | succeeded | failed | cancelled
    step: str = "Iniciando"
    progress: float = 0.0
    error: str | None = None
    logs: list[dict] = field(default_factory=list)
    task: asyncio.Task | None = None

    def public(self) -> dict:
        return {k: getattr(self, k) for k in ("kind", "job_id", "status", "step", "progress", "error")} | {"logs": self.logs[-50:]}


runs: dict[str, Run] = {}


def get(project_id: str) -> Run | None:
    return runs.get(project_id)


async def _emit(run: Run, message: str, level: str = "info") -> None:
    run.logs.append({"ts": datetime.now(UTC).isoformat(), "level": level, "message": message})
    log.info(message, extra={"extra_fields": {"project_id": run.project_id, "kind": run.kind}})
    try:
        await jobs.log(run.user, run.job_id, message, level)
    except HTTPException:
        pass  # log remoto é best-effort; o local já foi gravado


async def _step(run: Run, name: str, progress: float) -> None:
    run.step, run.progress = name, progress
    await _emit(run, name)
    try:
        await jobs.progress(run.user, run.job_id, progress)
    except HTTPException:
        pass


Body = Callable[[Run], Awaitable[dict]]


async def start(project_id: str, user: User, kind: str, input_: dict, body: Body) -> Run:
    current = runs.get(project_id)
    if current and current.status == "running":
        raise HTTPException(409, "Já existe uma produção em andamento neste projeto")
    run = Run(project_id=project_id, kind=kind, user=user)
    run.job_id = (await jobs.start(user, kind, input_, project_id))["id"]
    runs[project_id] = run

    async def wrapper():
        try:
            output = await body(run)
            run.status, run.progress, run.step = "succeeded", 1.0, "Concluído"
            await _emit(run, "Concluído")
            await jobs.finish(run.user, run.job_id, output=output)
        except asyncio.CancelledError:
            run.status, run.step = "cancelled", "Cancelado"
            await _emit(run, "Cancelado pelo usuário", "warning")
            await jobs.finish(run.user, run.job_id, cancelled=True)
        except (ProviderError, HTTPException, ValueError) as e:
            run.status, run.error = "failed", str(getattr(e, "detail", e))
            await _emit(run, f"Falhou: {run.error}", "error")
            await jobs.finish(run.user, run.job_id, error=run.error)
        except Exception as e:
            log.exception("falha inesperada na produção")
            run.status, run.error = "failed", f"{type(e).__name__}: {e}"
            await _emit(run, f"Falhou: {run.error}", "error")
            await jobs.finish(run.user, run.job_id, error=run.error)

    run.task = asyncio.create_task(wrapper())
    return run


async def cancel(project_id: str) -> bool:
    run = runs.get(project_id)
    if not run or run.status != "running" or not run.task:
        return False
    run.task.cancel()
    await comfyui.interrupt()  # para a geração de imagem em curso; FFmpeg em andamento termina o clipe atual
    return True


# ---------- etapas ----------

def _drop(project_id: str, folder: str, name: str | None) -> None:
    """Remove a mídia substituída de uma cena (só arquivos gerados pela própria cena)."""
    if name and name.startswith("cena-"):
        (files.project_dir(project_id) / folder / name).unlink(missing_ok=True)


async def make_images(run: Run, t: Timeline, aspect: str, p0: float, p1: float, only: set[str] | None = None) -> None:
    todo = [s for s in t.scenes if (only is None and not s.image) or (only and s.id in only)]
    if not todo:
        return
    await free_gpu_for_images()  # LLM, voz e SDXL não cabem juntos em 12 GB
    w, h = SDXL_SIZES.get(aspect, SDXL_SIZES["16:9"])
    for i, s in enumerate(todo):
        await _step(run, f"Imagem da cena {t.scenes.index(s) + 1}/{len(t.scenes)}", p0 + (p1 - p0) * i / len(todo))
        png = await get_image().generate(s.visual_prompt, settings.image_checkpoint, w, h, NEGATIVE)
        old = s.image
        s.image = files.save_bytes(run.project_id, "generated", f"cena-{s.id}.png", png).name
        _drop(run.project_id, "generated", old)
        timeline.save(run.project_id, t)  # salva a cada cena: reprocessar continua daqui
    await comfyui.free_memory()


async def make_narration(run: Run, t: Timeline, p0: float, p1: float, only: set[str] | None = None) -> None:
    todo = [s for s in t.scenes if s.narration.strip() and ((only is None and not s.audio) or (only and s.id in only))]
    if not todo:
        return
    tts, model, default_voice = tts_defaults()
    voice = t.voice or default_voice
    await comfyui.free_memory()  # com o SDXL na VRAM, o motor de voz trava esperando memória
    for i, s in enumerate(todo):
        await _step(run, f"Narração da cena {t.scenes.index(s) + 1}/{len(t.scenes)}", p0 + (p1 - p0) * i / len(todo))
        wav = await tts.synthesize(s.narration, model, voice)
        info = files.save_bytes(run.project_id, "audio", f"cena-{s.id}.wav", wav)
        old, s.audio = s.audio, info.name
        _drop(run.project_id, "audio", old)
        s.audio_duration = await render.media_duration(files.project_dir(run.project_id) / "audio" / info.name)
        timeline.save(run.project_id, t)


async def make_render(run: Run, t: Timeline, aspect: str, p0: float) -> str:
    await _step(run, "Montagem com FFmpeg", p0)

    def note(msg: str) -> None:
        run.step = msg
        run.logs.append({"ts": datetime.now(UTC).isoformat(), "level": "info", "message": msg})

    name = await render.render(run.project_id, t, aspect, note)
    t.render = name
    timeline.save(run.project_id, t)
    return name


# ---------- execuções ----------

def auto_body(request: str, seconds: int, voice: str | None, aspect: str, replan: bool) -> Body:
    async def body(run: Run) -> dict:
        t = None if replan else timeline.load(run.project_id)
        if t is None:
            await _step(run, "Escrevendo roteiro e planejando cenas", 0.02)
            t = await planner.plan(request, seconds)
            t.voice = voice
            timeline.save(run.project_id, t)
            await _emit(run, f"Roteiro: \"{t.title}\" com {len(t.scenes)} cenas")
        else:
            await _emit(run, "Retomando a partir da timeline existente")
        await make_images(run, t, aspect, 0.10, 0.65)
        await make_narration(run, t, 0.65, 0.80)
        name = await make_render(run, t, aspect, 0.82)
        return {"render": name, "scenes": len(t.scenes), "duration": timeline.total_duration(t)}

    return body


def scene_body(scene_id: str, what: str, aspect: str) -> Body:
    async def body(run: Run) -> dict:
        t = timeline.load(run.project_id)
        if not t or not any(s.id == scene_id for s in t.scenes):
            raise ValueError("Cena não encontrada")
        if what in ("image", "both"):
            await make_images(run, t, aspect, 0.0, 0.5, only={scene_id})
        if what in ("narration", "both"):
            await make_narration(run, t, 0.5, 0.9, only={scene_id})
        return {"scene": scene_id, "what": what}

    return body


def render_body(aspect: str) -> Body:
    async def body(run: Run) -> dict:
        t = timeline.load(run.project_id)
        if not t:
            raise ValueError("Este projeto ainda não tem timeline")
        # cenas novas/editadas no editor podem estar sem mídia: gera só o que falta
        await make_images(run, t, aspect, 0.0, 0.4)
        await make_narration(run, t, 0.4, 0.6)
        name = await make_render(run, t, aspect, 0.6)
        return {"render": name, "duration": timeline.total_duration(t)}

    return body
