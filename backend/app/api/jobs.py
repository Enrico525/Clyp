from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.auth import User, current_user
from app.services.db import rest

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("")
async def list_jobs(
    project_id: UUID | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(current_user),
):
    params = {
        "select": "id,kind,status,progress,error,machine_id,project_id,created_at,started_at,finished_at",
        "order": "created_at.desc",
        "limit": str(limit),
    }
    if project_id:
        params["project_id"] = f"eq.{project_id}"
    return await rest(user, "GET", "jobs", params=params)
