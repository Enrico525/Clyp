"""Timeline do projeto: a fonte da verdade da produção. Fica em <projeto>/timeline.json.

O pipeline automático cria a timeline; o editor a altera; a montagem só lê. Assim dá para mudar
uma cena e re-renderizar sem regenerar o resto.
"""

import json
import uuid
from typing import Literal

from pydantic import BaseModel, Field

from app.services.files import project_dir

Motion = Literal["zoom_in", "zoom_out", "pan_left", "pan_right", "none"]
Transition = Literal["fade", "none"]


class Scene(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    narration: str = Field(default="", max_length=2000)
    visual_prompt: str = Field(default="", max_length=2000)
    min_duration: float = Field(default=3.0, ge=1.0, le=60.0)  # cenas sem narração ou narração curta
    motion: Motion = "zoom_in"
    image: str | None = None  # nome em generated/
    audio: str | None = None  # nome em audio/
    audio_duration: float | None = None  # medido com ffprobe


class Timeline(BaseModel):
    version: int = 1
    title: str = Field(default="Sem título", max_length=200)
    request: str = Field(default="", max_length=4000)
    language: str = "pt"
    voice: str | None = None
    transition: Transition = "fade"
    transition_duration: float = Field(default=0.4, ge=0.0, le=2.0)
    music: str | None = None  # arquivo em uploads/ ou audio/
    music_volume: float = Field(default=0.15, ge=0.0, le=1.0)
    narration_volume: float = Field(default=1.0, ge=0.0, le=2.0)
    subtitles: bool = True
    scenes: list[Scene] = Field(default_factory=list, max_length=60)
    render: str | None = None  # último vídeo em exports/


def scene_duration(s: Scene) -> float:
    """Narração + respiro, nunca abaixo do mínimo da cena."""
    return round(max(s.min_duration, (s.audio_duration or 0) + 0.5), 3)


def total_duration(t: Timeline) -> float:
    return round(sum(scene_duration(s) for s in t.scenes), 3)


def path(project_id: str):
    return project_dir(project_id) / "timeline.json"


def load(project_id: str) -> Timeline | None:
    p = path(project_id)
    if not p.exists():
        return None
    return Timeline.model_validate_json(p.read_text(encoding="utf-8"))


def save(project_id: str, t: Timeline) -> Timeline:
    p = path(project_id)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(t.model_dump(), ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)
    return t
