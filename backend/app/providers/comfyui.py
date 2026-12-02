"""ComfyUI: geração de imagem por workflow (API /prompt + /history + /view)."""

import asyncio
import random
import uuid

import httpx

from app.core.config import settings
from app.providers.base import ProviderError


def txt2img_workflow(prompt: str, checkpoint: str, width: int, height: int, negative: str, seed: int) -> dict:
    """Workflow padrão text-to-image (formato de API do ComfyUI). Funciona com SDXL e SD1.5."""
    return {
        "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": checkpoint}},
        "5": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["4", 1]}},
        "7": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["4", 1]}},
        "3": {
            "class_type": "KSampler",
            "inputs": {
                "seed": seed, "steps": 28, "cfg": 6.5, "sampler_name": "dpmpp_2m", "scheduler": "karras",
                "denoise": 1.0, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0],
            },
        },
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "clyp", "images": ["8", 0]}},
    }


class ComfyUIProvider:
    name = "comfyui"

    async def _request(self, method: str, path: str, timeout: float = 30, **kw) -> httpx.Response:
        base = settings.comfyui_url.rstrip("/")
        try:
            async with httpx.AsyncClient(timeout=timeout) as c:
                r = await c.request(method, f"{base}{path}", **kw)
        except httpx.HTTPError as e:
            raise ProviderError(f"ComfyUI indisponível em {base}: {type(e).__name__}") from e
        if r.status_code >= 400:
            raise ProviderError(f"ComfyUI respondeu {r.status_code}: {r.text[:500]}")
        return r

    async def list_checkpoints(self) -> list[str]:
        info = (await self._request("GET", "/object_info/CheckpointLoaderSimple")).json()
        return info["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]

    async def generate(
        self, prompt: str, checkpoint: str, width: int, height: int, negative: str = "", seed: int | None = None,
        timeout: float = 600,
    ) -> bytes:
        seed = seed if seed is not None else random.randint(0, 2**32 - 1)
        wf = txt2img_workflow(prompt, checkpoint, width, height, negative, seed)
        prompt_id = (await self._request("POST", "/prompt", json={"prompt": wf, "client_id": uuid.uuid4().hex})).json()["prompt_id"]

        # shortcut: polling de /history a cada 1 s; trocar por WebSocket quando houver progresso por etapa (Fase 4).
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while loop.time() < deadline:
            hist = (await self._request("GET", f"/history/{prompt_id}")).json().get(prompt_id)
            if hist:
                status = hist.get("status", {})
                if status.get("status_str") == "error":
                    msgs = [m for m in status.get("messages", []) if m[0] == "execution_error"]
                    raise ProviderError(f"ComfyUI falhou: {msgs[0][1].get('exception_message', msgs) if msgs else status}")
                for out in hist.get("outputs", {}).values():
                    for img in out.get("images", []):
                        params = {"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")}
                        return (await self._request("GET", "/view", params=params, timeout=60)).content
            await asyncio.sleep(1)
        raise ProviderError(f"ComfyUI não terminou em {timeout:.0f}s")

    async def interrupt(self) -> None:
        try:
            await self._request("POST", "/interrupt")
        except ProviderError:
            pass

    async def free_memory(self) -> None:
        try:
            await self._request("POST", "/free", json={"unload_models": True, "free_memory": True})
        except ProviderError:
            pass
