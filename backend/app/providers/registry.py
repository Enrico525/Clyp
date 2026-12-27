from app.core.config import settings
from app.providers.base import ImageProvider, LLMProvider, ProviderError, STTProvider, TTSProvider
from app.providers.comfyui import ComfyUIProvider
from app.providers.ollama import OllamaProvider
from app.providers.speaches import SpeachesProvider
from app.providers.voicestudio import VoiceStudioProvider

# Novos provedores (Claude, OpenAI, ElevenLabs...) entram aqui sem mudar quem os usa.
ollama = OllamaProvider()
speaches = SpeachesProvider()
voicestudio = VoiceStudioProvider()
comfyui = ComfyUIProvider()

_llm: dict[str, LLMProvider] = {"ollama": ollama}
_stt: dict[str, STTProvider] = {"speaches": speaches}
_tts: dict[str, TTSProvider] = {"speaches": speaches, "voicestudio": voicestudio}
_image: dict[str, ImageProvider] = {"comfyui": comfyui}


def _get(kind: str, table: dict, name: str):
    try:
        return table[name]
    except KeyError:
        raise ProviderError(f"Provedor {kind} desconhecido: {name}") from None


def get_llm(name: str = "ollama") -> LLMProvider:
    return _get("LLM", _llm, name)


def get_stt(name: str = "speaches") -> STTProvider:
    return _get("STT", _stt, name)


def get_tts(name: str | None = None) -> TTSProvider:
    return _get("TTS", _tts, name or settings.tts_provider)


def tts_defaults() -> tuple[TTSProvider, str, str]:
    """Provedor, modelo e voz padrão do motor de voz escolhido em Configurações."""
    if settings.tts_provider == "voicestudio":
        return voicestudio, settings.voicestudio_engine, settings.voicestudio_voice
    return speaches, settings.tts_model, settings.tts_voice


def get_image(name: str = "comfyui") -> ImageProvider:
    return _get("imagem", _image, name)


async def free_gpu_for_images() -> None:
    """LLM, voz e SDXL não cabem juntos em 12 GB: descarrega os outros antes de gerar imagem."""
    await ollama.unload_all()
    await voicestudio.flush()


def llm_names() -> list[str]:
    return list(_llm)
