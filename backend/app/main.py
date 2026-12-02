import logging
from contextlib import asynccontextmanager

from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.api import ai as ai_api
from app.api import jobs as jobs_api
from app.api import production as production_api
from app.api import projects as projects_api
from app.api import settings as settings_api
from app.core.auth import User, current_user
from app.core.config import ensure_storage, settings
from app.core.logging import setup_logging
from app.providers.base import ProviderError
from app.providers.registry import get_llm, llm_names
from app.services import engines, hardware, health, jobs

log = logging.getLogger("clyp")


@asynccontextmanager
async def lifespan(_: FastAPI):
    setup_logging()
    storage = ensure_storage()
    log.info("backend iniciado", extra={"extra_fields": {"storage": str(storage), "port": settings.port}})
    yield


app = FastAPI(title="Clyp API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])
app.include_router(projects_api.router)
app.include_router(jobs_api.router)
app.include_router(ai_api.router)
app.include_router(production_api.router)
app.include_router(settings_api.router)


@app.get("/api/health")
async def api_health():
    return {"status": "ok", "version": app.version}


@app.get("/api/config")
async def public_config():
    """Só valores públicos: o frontend precisa deles para o login do Supabase."""
    return {"supabase_url": settings.supabase_url, "supabase_anon_key": settings.supabase_anon_key}


@app.get("/api/system/hardware", response_model=hardware.Hardware)
async def system_hardware():
    return hardware.detect()


@app.get("/api/system/services", response_model=list[health.ServiceStatus])
async def system_services():
    return await health.check_all()


@app.get("/api/system/storage")
async def system_storage():
    return {"path": str(settings.storage_dir)}


@app.post("/api/engines/up", response_model=engines.EngineResult)
async def engines_up():
    return await engines.up(hardware.detect().profile)


@app.post("/api/engines/down", response_model=engines.EngineResult)
async def engines_down():
    return await engines.down()


@app.get("/api/engines/status", response_model=engines.EngineResult)
async def engines_status():
    return await engines.status()


class GenerateRequest(BaseModel):
    provider: str = "ollama"
    model: str = Field(min_length=1, max_length=200)
    prompt: str = Field(min_length=1, max_length=20_000)
    system: str | None = Field(default=None, max_length=5_000)
    project_id: UUID | None = None


@app.get("/api/llm/providers")
async def llm_providers():
    return llm_names()


@app.get("/api/llm/models")
async def llm_models(provider: str = "ollama"):
    try:
        return await get_llm(provider).list_models()
    except ProviderError as e:
        raise HTTPException(503, str(e)) from e


@app.post("/api/llm/generate")
async def llm_generate(req: GenerateRequest, user: User = Depends(current_user)):
    pid = str(req.project_id) if req.project_id else None
    job = await jobs.start(user, "llm", {"provider": req.provider, "model": req.model, "prompt": req.prompt[:500]}, pid)
    try:
        text = await get_llm(req.provider).generate(req.model, req.prompt, req.system)
    except ProviderError as e:
        log.warning("falha no LLM", extra={"extra_fields": {"provider": req.provider, "error": str(e)}})
        await jobs.finish(user, job["id"], error=str(e))
        raise HTTPException(503, str(e)) from e
    await jobs.finish(user, job["id"], output={"response": text})
    return {"response": text, "job_id": job["id"]}
