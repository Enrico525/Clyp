import logging
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.core.auth import User, current_user
from app.services import files
from app.services.db import get_one, rest

router = APIRouter(prefix="/api/projects", tags=["projects"])
log = logging.getLogger("clyp.projects")

Aspect = Literal["16:9", "9:16", "1:1", "4:5"]


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    aspect_ratio: Aspect = "16:9"


class ProjectPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    aspect_ratio: Aspect | None = None


@router.get("")
async def list_projects(user: User = Depends(current_user)):
    return await rest(user, "GET", "projects", params={"order": "updated_at.desc"})


@router.post("", status_code=201)
async def create_project(body: ProjectIn, user: User = Depends(current_user)):
    project = (await rest(user, "POST", "projects", json=body.model_dump()))[0]
    files.create_project_dir(project["id"])
    return project


@router.get("/{project_id}")
async def get_project(project_id: UUID, user: User = Depends(current_user)):
    return await get_one(user, "projects", str(project_id))


@router.patch("/{project_id}")
async def update_project(project_id: UUID, body: ProjectPatch, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    patch = body.model_dump(exclude_unset=True) | {"updated_at": datetime.now(UTC).isoformat()}
    return (await rest(user, "PATCH", "projects", params={"id": f"eq.{project_id}"}, json=patch))[0]


@router.delete("/{project_id}", status_code=204)
async def delete_project(project_id: UUID, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))  # 404 se não for do usuário
    await rest(user, "DELETE", "projects", params={"id": f"eq.{project_id}"})
    files.delete_project_dir(str(project_id))
    log.info("projeto excluído", extra={"extra_fields": {"project_id": str(project_id)}})


@router.get("/{project_id}/files", response_model=list[files.FileInfo])
async def list_files(project_id: UUID, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    return files.list_files(str(project_id))


@router.get("/{project_id}/files/{folder}/{name}")
async def download_file(project_id: UUID, folder: str, name: str, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    return FileResponse(files.resolve(str(project_id), folder, name))


@router.post("/{project_id}/files", response_model=files.FileInfo, status_code=201)
async def upload_file(project_id: UUID, file: UploadFile, user: User = Depends(current_user)):
    await get_one(user, "projects", str(project_id))
    info = await files.save_upload(str(project_id), file)
    log.info("upload", extra={"extra_fields": {"project_id": str(project_id), "file": info.name, "size": info.size}})
    return info
