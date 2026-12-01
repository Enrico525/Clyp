import httpx

from app.providers.base import ProviderError


class OllamaProvider:
    name = "ollama"

    def __init__(self, base_url: str, timeout: float = 300.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    async def _request(self, method: str, path: str, **kw) -> dict:
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                r = await client.request(method, f"{self.base_url}{path}", **kw)
        except httpx.HTTPError as e:
            raise ProviderError(f"Ollama indisponível em {self.base_url}: {e}") from e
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

    async def unload(self, model: str) -> None:
        """Libera a VRAM antes de outro motor (ex.: ComfyUI) usar a GPU."""
        await self._request("POST", "/api/generate", json={"model": model, "keep_alive": 0})
