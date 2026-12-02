"""Valida o JWT do Supabase Auth localmente (chaves públicas via JWKS; nenhum segredo no app)."""

from dataclasses import dataclass

import jwt
from fastapi import Header, HTTPException

from app.core.config import settings

_jwks = jwt.PyJWKClient(f"{settings.supabase_url}/auth/v1/.well-known/jwks.json", cache_keys=True)


@dataclass(frozen=True)
class User:
    id: str
    email: str | None
    token: str


def verify_token(token: str) -> User:
    try:
        key = _jwks.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=f"{settings.supabase_url}/auth/v1",
            leeway=120,  # relógio do PC fora de sincronia (visto: 40 s atrasado) não pode derrubar o login
        )
    except jwt.PyJWKClientError as e:
        raise HTTPException(503, f"Não foi possível obter as chaves do Supabase: {e}") from e
    except jwt.PyJWTError as e:
        raise HTTPException(401, f"Sessão inválida: {e}") from e
    return User(id=claims["sub"], email=claims.get("email"), token=token)


def current_user(authorization: str = Header(default="")) -> User:
    """Dependência FastAPI. Síncrona de propósito: o FastAPI roda em threadpool (o JWKS usa urllib)."""
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Faça login para continuar")
    return verify_token(token)
