"""Speaches: Whisper (STT) e Kokoro/Piper (TTS) com API compatível com OpenAI."""

from pathlib import Path

import httpx

from app.core.config import settings
from app.providers.base import ProviderError, Segment, Transcript


class SpeachesProvider:
    name = "speaches"

    async def _request(self, method: str, path: str, timeout: float = 600, **kw) -> httpx.Response:
        base = settings.speech_url.rstrip("/")
        try:
            async with httpx.AsyncClient(timeout=timeout) as c:
                r = await c.request(method, f"{base}{path}", **kw)
        except httpx.HTTPError as e:
            raise ProviderError(f"Speaches indisponível em {base}: {type(e).__name__}") from e
        if r.status_code >= 400:
            raise ProviderError(f"Speaches respondeu {r.status_code}: {r.text[:300]}")
        return r

    async def transcribe(self, audio: Path, model: str, language: str | None = None) -> Transcript:
        data = {"model": model, "response_format": "verbose_json", "timestamp_granularities[]": "segment"}
        if language:
            data["language"] = language
        with audio.open("rb") as f:
            r = await self._request("POST", "/v1/audio/transcriptions", data=data, files={"file": (audio.name, f)})
        body = r.json()
        segs = [Segment(float(s["start"]), float(s["end"]), s["text"].strip()) for s in body.get("segments") or []]
        return Transcript(text=body.get("text", "").strip(), language=body.get("language"), segments=segs)

    async def synthesize(self, text: str, model: str, voice: str, speed: float = 1.0) -> bytes:
        body = {"model": model, "voice": voice, "input": text, "response_format": "wav", "speed": speed}
        return (await self._request("POST", "/v1/audio/speech", json=body)).content

    async def installed_models(self) -> list[str]:
        r = await self._request("GET", "/v1/models", timeout=15)
        return [m["id"] for m in r.json().get("data", [])]

    async def download_model(self, model_id: str) -> None:
        await self._request("POST", f"/v1/models/{model_id}", timeout=3600)

    async def voices(self, model: str) -> list[str]:
        """Vozes do modelo TTS, lidas do registro do Speaches (não há endpoint próprio de vozes)."""
        r = await self._request("GET", "/v1/registry", timeout=30, params={"task": "text-to-speech"})
        entry = next((m for m in r.json().get("data", []) if m.get("id") == model), None)
        if not entry:
            raise ProviderError(f"Modelo TTS {model} não está no registro do Speaches")
        names = [v["name"] if isinstance(v, dict) else v for v in entry.get("voices", [])]
        # pt-BR primeiro (prefixos p*_ no Kokoro), depois o resto
        return sorted(names, key=lambda n: (not n.startswith(("pf_", "pm_")), n))
