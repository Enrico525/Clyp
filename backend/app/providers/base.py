from typing import Protocol


class ProviderError(Exception):
    """Falha de um provedor de IA (indisponível, modelo ausente, resposta inválida)."""


class LLMProvider(Protocol):
    name: str

    async def list_models(self) -> list[str]: ...

    async def generate(self, model: str, prompt: str, system: str | None = None) -> str: ...
