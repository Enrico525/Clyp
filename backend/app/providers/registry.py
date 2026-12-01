from app.core.config import settings
from app.providers.base import LLMProvider, ProviderError
from app.providers.ollama import OllamaProvider

# Novos provedores (Claude, OpenAI...) entram aqui sem mudar quem os usa.
_llm: dict[str, LLMProvider] = {"ollama": OllamaProvider(settings.ollama_url)}


def get_llm(name: str = "ollama") -> LLMProvider:
    try:
        return _llm[name]
    except KeyError:
        raise ProviderError(f"Provedor LLM desconhecido: {name}") from None


def llm_names() -> list[str]:
    return list(_llm)
