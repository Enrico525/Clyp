"""VoiceStudio (OmniVoice): TTS compatível com OpenAI + perfis de voz para clonagem."""

from pathlib import Path
from typing import Literal

import httpx

from app.core.config import settings
from app.providers.base import ProviderError

DEFAULT_VOICE = "alloy"  # alias OpenAI = voz padrão do motor ativo


class VoiceStudioProvider:
    name = "voicestudio"

    async def _request(self, method: str, path: str, timeout: float = 30, **kw) -> httpx.Response:
        base = settings.voicestudio_url.rstrip("/")
        headers = {"Authorization": f"Bearer {settings.voicestudio_key}"}
        try:
            async with httpx.AsyncClient(timeout=timeout) as c:
                r = await c.request(method, f"{base}{path}", headers=headers, **kw)
        except httpx.TimeoutException as e:
            raise ProviderError(f"VoiceStudio não respondeu em {timeout:.0f}s (GPU ocupada por outro motor?)") from e
        except httpx.HTTPError as e:
            raise ProviderError(f"VoiceStudio indisponível em {base}: {type(e).__name__}") from e
        if r.status_code >= 400:
            raise ProviderError(_error_message(r))
        return r

    async def synthesize(self, text: str, model: str, voice: str, speed: float = 1.0) -> bytes:
        # `model` é do contrato TTS (Kokoro etc.); aqui o motor vem das configurações do VoiceStudio
        body = {
            "model": settings.voicestudio_engine, "input": text, "voice": voice or DEFAULT_VOICE,
            "language": "pt", "response_format": "wav", "speed": speed,
        }
        # 1ª chamada carrega o modelo (~100 s nesta GPU); depois ~2 s
        return (await self._request("POST", "/v1/audio/speech", timeout=300, json=body)).content

    async def profiles(self) -> list[dict]:
        data = (await self._request("GET", "/profiles")).json()
        items = data.get("profiles", data) if isinstance(data, dict) else data
        return [{"id": p["id"], "name": p.get("name") or p["id"], "kind": p.get("kind")} for p in items if isinstance(p, dict)]

    async def voices(self) -> list[str]:
        return [DEFAULT_VOICE] + [p["name"] for p in await self.profiles()]

    async def clone(
        self, name: str, audio: Path, basis: Literal["own_voice", "speaker_permission"], ref_text: str = ""
    ) -> dict:
        """Cria um perfil de voz a partir de uma gravação e registra a declaração de consentimento."""
        with audio.open("rb") as f:
            r = await self._request(
                "POST", "/profiles", timeout=300,
                data={"name": name, "kind": "clone", "language": "pt", "ref_text": ref_text},
                files={"ref_audio": (audio.name, f)},
            )
        profile = r.json()
        pid = profile.get("id") or profile.get("profile", {}).get("id")
        if not pid:
            raise ProviderError(f"VoiceStudio não devolveu o id do perfil: {str(profile)[:200]}")
        await self._request("POST", f"/profiles/{pid}/attestation", json={"basis": basis})
        return {"id": pid, "name": name}

    async def delete_profile(self, profile_id: str) -> None:
        await self._request("DELETE", f"/profiles/{profile_id}")

    async def flush(self) -> None:
        """Libera a VRAM antes da geração de imagem. Silencioso se o VoiceStudio estiver fora."""
        try:
            await self._request("POST", "/system/flush-memory", timeout=60)
        except ProviderError:
            pass


def _error_message(r: httpx.Response) -> str:
    try:
        body = r.json()
    except ValueError:
        return f"VoiceStudio respondeu {r.status_code}: {r.text[:300]}"
    err = body.get("error") or {}
    if err.get("code") == "model_licence_required" or body.get("detail", {}).get("code") == "model_licence_required":
        return "Licença do modelo de voz não aceita: abra http://localhost:3900 > Model Catalogue e aceite."
    detail = err.get("message") or body.get("detail")
    return f"VoiceStudio respondeu {r.status_code}: {str(detail)[:300]}"
