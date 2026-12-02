import httpx

from app.core.config import settings
from app.providers.base import ProviderError


class OllamaProvider:
    name = "ollama"

    def __init__(self, timeout: float = 300.0):
        self.timeout = timeout

    async def _request(self, method: str, path: str, **kw) -> dict:
        base = settings.ollama_url.rstrip("/")  # lido a cada chamada: Configurações pode mudar
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                r = await client.request(method, f"{base}{path}", **kw)
        except httpx.HTTPError as e:
            raise ProviderError(f"Ollama indisponível em {base}: {type(e).__name__}") from e
        if r.status_code >= 400:
            raise ProviderError(f"Ollama respondeu {r.status_code}: {r.text[:300]}")
        return r.json()

    async def list_models(self) -> list[str]:
        data = await self._request("GET", "/api/tags")
        return [m["name"] for m in data.get("models", [])]

    async def generate(self, model: str, prompt: str, system: str | None = None) -> str:
        body = {"model": model, "prompt": prompt, "stream": False}
        if system:
            body["system"] = system
        data = await self._request("POST", "/api/generate", json=body)
        return data.get("response", "")

    async def generate_json(self, model: str, prompt: str, schema: dict, system: str | None = None) -> str:
        """Saída estruturada: o Ollama restringe a resposta ao JSON Schema dado."""
        body = {"model": model, "prompt": prompt, "stream": False, "format": schema, "options": {"temperature": 0.7}}
        if system:
            body["system"] = system
        data = await self._request("POST", "/api/generate", json=body)
        return data.get("response", "")

    async def unload_all(self) -> None:
        """Libera a VRAM antes de outro motor (ex.: ComfyUI) usar a GPU. Silencioso se o Ollama estiver fora."""
        try:
            loaded = (await self._request("GET", "/api/ps")).get("models", [])
            for m in loaded:
                await self._request("POST", "/api/generate", json={"model": m["name"], "keep_alive": 0})
        except ProviderError:
            pass
