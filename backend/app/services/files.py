"""Arquivos de mídia de cada projeto, guardados só no disco local."""

import re
import shutil
from datetime import UTC, datetime
from pathlib import Path

from fastapi import HTTPException, UploadFile
from pydantic import BaseModel

from app.core.config import settings

PROJECT_SUBDIRS = ("uploads", "generated", "audio", "exports")
KINDS = {
    "video": {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"},
    "audio": {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".opus"},
    "image": {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"},
    "text": {".txt", ".md", ".srt", ".vtt"},
}
CHUNK = 1024 * 1024


class FileInfo(BaseModel):
    name: str
    kind: str
    size: int
    modified: datetime


def kind_of(name: str) -> str | None:
    ext = Path(name).suffix.lower()
    return next((k for k, exts in KINDS.items() if ext in exts), None)


def safe_name(name: str) -> str:
    """Só o nome do arquivo, sem caminho nem caracteres proibidos no Windows."""
    base = Path(name.replace("\\", "/")).name
    base = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", base).strip(" .")
    if not base:
        raise HTTPException(400, "Nome de arquivo inválido")
    return base[:200]


def project_dir(project_id: str) -> Path:
    return settings.storage_dir / "projects" / project_id


def create_project_dir(project_id: str) -> Path:
    root = project_dir(project_id)
    for sub in PROJECT_SUBDIRS:
        (root / sub).mkdir(parents=True, exist_ok=True)
    return root


def delete_project_dir(project_id: str) -> None:
    shutil.rmtree(project_dir(project_id), ignore_errors=True)


def _unique(path: Path) -> Path:
    n = 1
    candidate = path
    while candidate.exists():
        candidate = path.with_name(f"{path.stem} ({n}){path.suffix}")
        n += 1
    return candidate


async def save_upload(project_id: str, upload: UploadFile) -> FileInfo:
    name = safe_name(upload.filename or "")
    kind = kind_of(name)
    if not kind:
        raise HTTPException(415, f"Tipo de arquivo não suportado: {Path(name).suffix or '(sem extensão)'}")
    dest = _unique(create_project_dir(project_id) / "uploads" / name)
    limit = settings.max_upload_mb * CHUNK
    size = 0
    tmp = dest.with_name(dest.name + ".part")
    try:
        with tmp.open("wb") as f:
            while chunk := await upload.read(CHUNK):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, f"Arquivo maior que {settings.max_upload_mb} MB")
                f.write(chunk)
        tmp.replace(dest)  # só aparece na lista depois de completo
    finally:
        tmp.unlink(missing_ok=True)
    return _info(dest)


def list_files(project_id: str) -> list[FileInfo]:
    folder = project_dir(project_id) / "uploads"
    if not folder.is_dir():
        return []
    files = [_info(p) for p in folder.iterdir() if p.is_file() and not p.name.endswith(".part")]
    return sorted(files, key=lambda f: f.modified, reverse=True)


def _info(p: Path) -> FileInfo:
    st = p.stat()
    return FileInfo(
        name=p.name,
        kind=kind_of(p.name) or "other",
        size=st.st_size,
        modified=datetime.fromtimestamp(st.st_mtime, UTC),
    )
