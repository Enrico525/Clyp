import asyncio
import shutil
import subprocess
import tempfile
from pathlib import Path

from fastapi import HTTPException

from app.core.config import settings


async def to_wav16k(src: Path) -> Path:
    """Extrai o áudio (de vídeo ou áudio) como WAV mono 16 kHz, o formato que o Whisper usa internamente."""
    exe = shutil.which(settings.ffmpeg_path)
    if not exe:
        raise HTTPException(503, "FFmpeg não encontrado")
    out = Path(tempfile.mkdtemp(prefix="clyp-")) / "audio.wav"
    proc = await asyncio.to_thread(
        subprocess.run,
        [exe, "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", str(out)],
        capture_output=True, text=True, timeout=1800,
    )
    if proc.returncode != 0:
        shutil.rmtree(out.parent, ignore_errors=True)
        raise HTTPException(422, f"FFmpeg não conseguiu ler o arquivo: {proc.stderr.strip()[:300]}")
    return out
