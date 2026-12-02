"""Acesso ao Postgres via PostgREST usando o token do próprio usuário: o RLS decide o que ele vê."""

import httpx
from fastapi import HTTPException

from app.core.auth import User
from app.core.config import settings


async def rest(user: User, method: str, table: str, *, params: dict | None = None, json=None) -> list[dict]:
    headers = {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {user.token}",
        "Prefer": "return=representation",
    }
    try:
        async with httpx.AsyncClient(timeout=15) as c:
            r = await c.request(method, f"{settings.supabase_url}/rest/v1/{table}", params=params, json=json, headers=headers)
    except httpx.HTTPError as e:
        raise HTTPException(503, f"Supabase indisponível: {type(e).__name__}") from e
    if r.status_code >= 400:
        detail = r.json().get("message", r.text) if r.headers.get("content-type", "").startswith("application/json") else r.text
        raise HTTPException(400 if r.status_code < 500 else 502, f"Supabase: {detail}")
    return r.json() if r.content else []


async def get_one(user: User, table: str, id_: str) -> dict:
    rows = await rest(user, "GET", table, params={"id": f"eq.{id_}", "limit": "1"})
    if not rows:
        raise HTTPException(404, "Não encontrado")
    return rows[0]
