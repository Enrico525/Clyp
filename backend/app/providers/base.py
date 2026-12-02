from dataclasses import dataclass
from pathlib import Path
from typing import Protocol


class ProviderError(Exception):
    """Falha de um provedor de IA (indisponível, modelo ausente, resposta inválida)."""


@dataclass
class Segment:
    start: float
    end: float
    text: str


@dataclass
class Transcript:
    text: str
    language: str | None
    segments: list[Segment]


class LLMProvider(Protocol):
    name: str

    async def list_models(self) -> list[str]: ...

    async def generate(self, model: str, prompt: str, system: str | None = None) -> str: ...


class STTProvider(Protocol):
    name: str

    async def transcribe(self, audio: Path, model: str, language: str | None = None) -> Transcript: ...


class TTSProvider(Protocol):
    name: str

    async def synthesize(self, text: str, model: str, voice: str, speed: float = 1.0) -> bytes:
        """Retorna áudio WAV."""
        ...


class ImageProvider(Protocol):
    name: str

    async def list_checkpoints(self) -> list[str]: ...

    async def generate(
        self, prompt: str, checkpoint: str, width: int, height: int, negative: str = "", seed: int | None = None
    ) -> bytes:
        """Retorna PNG."""
        ...
