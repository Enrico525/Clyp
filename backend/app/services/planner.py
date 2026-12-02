"""Transforma o pedido do usuário em um plano de cenas (roteiro + prompts visuais) com o LLM."""

from pydantic import BaseModel, Field, ValidationError

from app.core.config import settings
from app.providers.base import ProviderError
from app.providers.registry import ollama
from app.services.timeline import Scene, Timeline

WORDS_PER_SECOND = 2.4  # ritmo médio de narração em português


class PlannedScene(BaseModel):
    narration: str = Field(min_length=1, max_length=600)
    visual_prompt: str = Field(min_length=3, max_length=600)


class Plan(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    scenes: list[PlannedScene] = Field(min_length=1, max_length=30)


SYSTEM = (
    "Você é roteirista e diretor de vídeos curtos. Responda SOMENTE com JSON válido no esquema pedido. "
    "A narração é em português do Brasil, falada, natural, sem emojis, sem hashtags e sem indicações de cena. "
    "O visual_prompt é em INGLÊS, descreve UMA imagem estática para um gerador de imagens (assunto, ambiente, "
    "luz, enquadramento, estilo). Não peça texto escrito na imagem nem use nomes de pessoas reais, e não escreva "
    "essas regras dentro do visual_prompt: ele contém só a descrição da imagem."
)


def scene_count(seconds: int) -> int:
    return max(2, min(20, round(seconds / 6)))


def build_prompt(request: str, seconds: int) -> str:
    n = scene_count(seconds)
    words = round(seconds * WORDS_PER_SECOND)
    return (
        f"Pedido do usuário:\n{request}\n\n"
        f"Crie um vídeo de cerca de {seconds} segundos dividido em exatamente {n} cenas. "
        f"A narração somada deve ter por volta de {words} palavras ({round(words / n)} por cena). "
        "A primeira cena prende a atenção; a última fecha a ideia. "
        "Mantenha o mesmo estilo visual em todos os visual_prompt."
    )


async def plan(request: str, seconds: int, attempts: int = 2) -> Timeline:
    schema = Plan.model_json_schema()
    last = ""
    for _ in range(attempts):
        raw = await ollama.generate_json(settings.llm_model, build_prompt(request, seconds), schema, SYSTEM)
        try:
            p = Plan.model_validate_json(raw)
        except ValidationError as e:
            last = str(e)[:300]
            continue
        return Timeline(
            title=p.title.strip(),
            request=request,
            scenes=[Scene(narration=s.narration.strip(), visual_prompt=s.visual_prompt.strip()) for s in p.scenes],
        )
    raise ProviderError(f"O LLM não devolveu um plano válido: {last}")
