from app.providers.base import ImageProvider, LLMProvider, ProviderError, STTProvider, TTSProvider
from app.providers.comfyui import ComfyUIProvider
from app.providers.ollama import OllamaProvider
from app.providers.speaches import SpeachesProvider

# Novos provedores (Claude, OpenAI, ElevenLabs...) entram aqui sem mudar quem os usa.
ollama = OllamaProvider()
speaches = SpeachesProvider()
comfyui = ComfyUIProvider()

_llm: dict[str, LLMProvider] = {"ollama": ollama}
_stt: dict[str, STTProvider] = {"speaches": speaches}
_tts: dict[str, TTSProvider] = {"speaches": speaches}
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


def get_tts(name: str = "speaches") -> TTSProvider:
    return _get("TTS", _tts, name)


def get_image(name: str = "comfyui") -> ImageProvider:
    return _get("imagem", _image, name)


def llm_names() -> list[str]:
    return list(_llm)
