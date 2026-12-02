import json
import logging
from pathlib import Path

from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

CLYP_HOME = Path.home() / "Clyp"
MACHINE_FILE = CLYP_HOME / "machine.json"  # preferências desta máquina, editadas pela tela de Configurações


class Settings(BaseSettings):
    """Lido de variáveis de ambiente / .env e de machine.json. Nunca enviado inteiro ao frontend."""

    # %USERPROFILE%\Clyp\.env vale para o app instalado; backend/.env para desenvolvimento (tem prioridade).
    model_config = SettingsConfigDict(
        env_file=(CLYP_HOME / ".env", ".env"), env_prefix="CLYP_", extra="ignore", validate_assignment=True
    )

    host: str = "127.0.0.1"
    port: int = 8000
    # Origens que podem chamar a API: dev server e o protocolo do app Electron.
    cors_origins: list[str] = ["http://localhost:3000", "app://clyp"]

    storage_dir: Path = CLYP_HOME / "storage"

    ollama_url: str = "http://127.0.0.1:11434"
    speech_url: str = "http://127.0.0.1:8001"
    comfyui_url: str = "http://127.0.0.1:8188"
    ffmpeg_path: str = "ffmpeg"
    compose_file: Path = Path(__file__).resolve().parents[3] / "docker-compose.yml"

    # Modelos padrão (trocáveis em Configurações).
    llm_model: str = "qwen3:8b"
    stt_model: str = "deepdml/faster-whisper-large-v3-turbo-ct2"
    tts_model: str = "speaches-ai/Kokoro-82M-v1.0-ONNX"
    tts_voice: str = "pf_dora"
    image_checkpoint: str = "sd_xl_base_1.0.safetensors"

    # Chave publishable é pública por design (o RLS protege os dados); vai no app para funcionar em qualquer PC.
    supabase_url: str = "https://uqtljfahamvuxvrnkjlw.supabase.co"
    supabase_anon_key: str = "sb_publishable_v4wiB1xBf9oDnPEIwHiTUw_WuPxY5YZ"

    max_upload_mb: int = 4096


class MachineSettings(BaseModel):
    """O que a tela de Configurações pode mudar. Fica só neste PC."""

    storage_dir: Path | None = None
    ollama_url: str | None = Field(default=None, pattern=r"^https?://")
    speech_url: str | None = Field(default=None, pattern=r"^https?://")
    comfyui_url: str | None = Field(default=None, pattern=r"^https?://")
    llm_model: str | None = Field(default=None, max_length=200)
    stt_model: str | None = Field(default=None, max_length=200)
    tts_model: str | None = Field(default=None, max_length=200)
    tts_voice: str | None = Field(default=None, max_length=100)
    image_checkpoint: str | None = Field(default=None, max_length=300)


EDITABLE = tuple(MachineSettings.model_fields)


def _load_machine() -> dict:
    try:
        data = MachineSettings.model_validate_json(MACHINE_FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except ValueError as e:  # arquivo corrompido não pode impedir o app de abrir
        logging.getLogger("clyp").warning("machine.json inválido, ignorado", extra={"extra_fields": {"error": str(e)}})
        return {}
    return data.model_dump(exclude_none=True)


settings = Settings(**_load_machine())


def save_machine(patch: MachineSettings) -> None:
    changes = patch.model_dump(exclude_unset=True, exclude_none=True)
    for k, v in changes.items():
        setattr(settings, k, v)  # validate_assignment revalida
    current = {k: getattr(settings, k) for k in EDITABLE}
    CLYP_HOME.mkdir(parents=True, exist_ok=True)
    tmp = MACHINE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(current, default=str, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(MACHINE_FILE)
    ensure_storage()


STORAGE_SUBDIRS = ("projects", "uploads", "generated", "audio", "exports")


def ensure_storage() -> Path:
    for sub in STORAGE_SUBDIRS:
        (settings.storage_dir / sub).mkdir(parents=True, exist_ok=True)
    return settings.storage_dir
