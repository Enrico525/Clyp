"""Registro de tarefas no Supabase (status, tempo, erro, logs) para o histórico."""

import socket
from datetime import UTC, datetime

from app.core.auth import User
from app.services.db import rest

MACHINE = socket.gethostname()


def _now() -> str:
    return datetime.now(UTC).isoformat()


async def start(user: User, kind: str, input_: dict, project_id: str | None = None) -> dict:
    row = {"kind": kind, "status": "running", "input": input_, "started_at": _now(), "machine_id": MACHINE, "attempts": 1}
    if project_id:
        row["project_id"] = project_id
    return (await rest(user, "POST", "jobs", json=row))[0]


async def finish(
    user: User, job_id: str, *, output: dict | None = None, error: str | None = None, cancelled: bool = False
) -> None:
    status = "cancelled" if cancelled else "failed" if error else "succeeded"
    patch = {"status": status, "finished_at": _now(), "progress": 1 if status == "succeeded" else None}
    patch = {k: v for k, v in patch.items() if v is not None}
    if output is not None:
        patch["output"] = output
    if error:
        patch["error"] = error[:2000]
    await rest(user, "PATCH", "jobs", params={"id": f"eq.{job_id}"}, json=patch)


async def progress(user: User, job_id: str, value: float) -> None:
    await rest(user, "PATCH", "jobs", params={"id": f"eq.{job_id}"}, json={"progress": round(min(max(value, 0), 1), 3)})


async def log(user: User, job_id: str, message: str, level: str = "info") -> None:
    await rest(user, "POST", "job_logs", json={"job_id": job_id, "message": message[:2000], "level": level})
