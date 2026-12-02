from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Lido de variáveis de ambiente / backend/.env. Nunca enviado ao frontend."""

    # %USERPROFILE%\Clyp\.env vale para o app instalado; backend/.env para desenvolvimento (tem prioridade).
    model_config = SettingsConfigDict(
        env_file=(Path.home() / "Clyp" / ".env", ".env"), env_prefix="CLYP_", extra="ignore"
    )

    host: str = "127.0.0.1"
    port: int = 8000
    # Origens que podem chamar a API: dev server e o protocolo do app Electron.
    cors_origins: list[str] = ["http://localhost:3000", "app://clyp"]

    storage_dir: Path = Path.home() / "Clyp" / "storage"

    ollama_url: str = "http://127.0.0.1:11434"
    comfyui_url: str = "http://127.0.0.1:8188"
    ffmpeg_path: str = "ffmpeg"
    compose_file: Path = Path(__file__).resolve().parents[3] / "docker-compose.yml"

    # Chave publishable é pública por design (o RLS protege os dados); vai no app para funcionar em qualquer PC.
    supabase_url: str = "https://uqtljfahamvuxvrnkjlw.supabase.co"
    supabase_anon_key: str = "sb_publishable_v4wiB1xBf9oDnPEIwHiTUw_WuPxY5YZ"

    max_upload_mb: int = 4096


settings = Settings()

STORAGE_SUBDIRS = ("projects", "uploads", "generated", "audio", "exports")


def ensure_storage() -> Path:
    for sub in STORAGE_SUBDIRS:
        (settings.storage_dir / sub).mkdir(parents=True, exist_ok=True)
    return settings.storage_dir
