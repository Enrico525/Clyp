"""Montagem do vídeo com FFmpeg a partir da timeline.

1. cada cena vira um clipe (imagem com movimento + narração, duração exata);
2. clipes são unidos com transição (fade) ou corte seco;
3. passo final: trilha sonora em volume baixo + legendas queimadas.
"""

import asyncio
import re
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from pathlib import Path

from app.core.config import settings
from app.providers.base import ProviderError, Segment
from app.services import files
from app.services.subtitles import to_srt
from app.services.timeline import Scene, Timeline, scene_duration

FPS = 30
SIZES = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350)}


def ffmpeg() -> str:
    exe = shutil.which(settings.ffmpeg_path)
    if not exe:
        raise ProviderError("FFmpeg não encontrado")
    return exe


def ffprobe() -> str:
    exe = Path(ffmpeg()).with_name("ffprobe.exe" if ffmpeg().endswith(".exe") else "ffprobe")
    found = shutil.which(str(exe)) or shutil.which("ffprobe")
    if not found:
        raise ProviderError("ffprobe não encontrado")
    return found


async def _run(args: list[str], cwd: Path | None = None, timeout: float = 1800) -> str:
    proc = await asyncio.to_thread(subprocess.run, args, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        raise ProviderError(f"FFmpeg falhou: {proc.stderr.strip()[-600:]}")
    return proc.stdout


async def media_duration(path: Path) -> float:
    out = await _run([ffprobe(), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    return round(float(out.strip()), 3)


_encoder: list[str] | None = None


async def video_encoder() -> list[str]:
    """h264_nvenc se a GPU aceitar; senão libx264. Testado uma vez por processo."""
    global _encoder
    if _encoder is None:
        try:
            await _run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=s=256x256:d=0.2",
                        "-c:v", "h264_nvenc", "-f", "null", "-"], timeout=30)
            _encoder = ["-c:v", "h264_nvenc", "-preset", "p5", "-cq", "21"]
        except ProviderError:
            _encoder = ["-c:v", "libx264", "-preset", "medium", "-crf", "20"]
    return _encoder


def motion_filter(motion: str, w: int, h: int, frames: int) -> str:
    """Efeito Ken Burns com zoompan. A imagem é ampliada antes para o zoom não serrilhar."""
    big = f"scale={w * 2}:{h * 2}:force_original_aspect_ratio=increase,crop={w * 2}:{h * 2}"
    z = {
        "zoom_in": f"z='1+0.15*on/{frames}'",
        "zoom_out": f"z='1.15-0.15*on/{frames}'",
        "pan_left": "z='1.12'",
        "pan_right": "z='1.12'",
        "none": "z='1'",
    }[motion]
    x = {
        "pan_left": f"x='(iw-iw/zoom)*(1-on/{frames})'",
        "pan_right": f"x='(iw-iw/zoom)*on/{frames}'",
    }.get(motion, "x='iw/2-(iw/zoom/2)'")
    y = "y='ih/2-(ih/zoom/2)'"
    return f"{big},zoompan={z}:{x}:{y}:d={frames}:s={w}x{h}:fps={FPS},format=yuv420p"


def split_sentences(text: str) -> list[str]:
    parts = [p.strip() for p in re.split(r"(?<=[.!?…])\s+", text.strip()) if p.strip()]
    out: list[str] = []
    for p in parts:  # frases longas viram blocos de até ~12 palavras para caber na tela
        words = p.split()
        out += [" ".join(words[i:i + 12]) for i in range(0, len(words), 12)]
    return out


def subtitle_segments(t: Timeline, xfade: float) -> list[Segment]:
    """Legenda pelo texto conhecido da narração, distribuída pelo tamanho de cada trecho dentro da fala da cena."""
    segs, start = [], 0.0
    for s in t.scenes:
        dur = scene_duration(s)
        speech = s.audio_duration or 0
        chunks = split_sentences(s.narration) if speech else []
        total = sum(len(c) for c in chunks) or 1
        cursor = start + 0.1
        for c in chunks:
            length = speech * len(c) / total
            segs.append(Segment(round(cursor, 3), round(cursor + length, 3), c))
            cursor += length
        start += dur - xfade
    return segs


async def render(project_id: str, t: Timeline, aspect: str, log: Callable[[str], None]) -> str:
    if not t.scenes:
        raise ProviderError("A timeline não tem cenas")
    missing = [i + 1 for i, s in enumerate(t.scenes) if not s.image]
    if missing:
        raise ProviderError(f"Cenas sem imagem: {missing}")
    w, h = SIZES.get(aspect, SIZES["16:9"])
    enc = await video_encoder()
    root = files.project_dir(project_id)
    work = Path(tempfile.mkdtemp(prefix="clyp-render-"))
    xfade = t.transition_duration if t.transition == "fade" and len(t.scenes) > 1 else 0.0
    try:
        clips = []
        for i, s in enumerate(t.scenes, 1):
            log(f"Montando cena {i}/{len(t.scenes)}")
            dur = scene_duration(s)
            frames = max(1, round(dur * FPS))
            clip = work / f"scene{i:03}.mp4"
            # sem -loop: zoompan gera `d` quadros a partir de UMA imagem; com loop seriam d por quadro
            args = [ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", str(root / "generated" / s.image)]
            if s.audio:
                args += ["-i", str(root / "audio" / s.audio)]
            else:
                args += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
            args += ["-filter_complex",
                     f"[0:v]{motion_filter(s.motion, w, h, frames)}[v];"
                     f"[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:{dur},volume={t.narration_volume}[a]",
                     "-map", "[v]", "-map", "[a]", "-t", str(dur), "-r", str(FPS),
                     *enc, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", str(clip)]
            await _run(args)
            clips.append((clip, dur))

        log("Unindo cenas")
        joined = work / "joined.mp4"
        if xfade:
            inputs, chain, offset = [], [], 0.0
            for clip, _ in clips:
                inputs += ["-i", str(clip)]
            v_prev, a_prev = "0:v", "0:a"
            for i in range(1, len(clips)):
                offset += clips[i - 1][1] - xfade
                chain.append(f"[{v_prev}][{i}:v]xfade=transition=fade:duration={xfade}:offset={offset:.3f}[v{i}]")
                chain.append(f"[{a_prev}][{i}:a]acrossfade=d={xfade}[a{i}]")
                v_prev, a_prev = f"v{i}", f"a{i}"
            await _run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *inputs,
                        "-filter_complex", ";".join(chain), "-map", f"[{v_prev}]", "-map", f"[{a_prev}]",
                        *enc, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", str(joined)])
        else:
            (work / "list.txt").write_text("".join(f"file '{c.name}'\n" for c, _ in clips), encoding="utf-8")
            await _run([ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0",
                        "-i", "list.txt", "-c", "copy", str(joined)], cwd=work)

        log("Trilha sonora e legendas")
        vf, af_inputs, filters = [], ["-i", str(joined)], []
        if t.subtitles:
            srt = to_srt(subtitle_segments(t, xfade))
            if srt:
                (work / "subs.srt").write_text(srt, encoding="utf-8")
                files.save_bytes(project_id, "generated", "legendas.srt", srt.encode("utf-8"), overwrite=True)
                # unidades do libass para SRT: altura virtual de 288 linhas, escalada para o vídeo
                size, margin = (11, 40) if h > w else ((14, 24) if h == w else (18, 20))
                # caminho relativo (cwd=work): o filtro subtitles não aceita bem "C:\" no Windows
                vf.append(f"subtitles=subs.srt:force_style='FontName=Arial,FontSize={size},Bold=1,"
                          f"Outline=1.5,Shadow=0,Alignment=2,MarginV={margin}'")
        music = _music_path(root, t.music)
        if music:
            af_inputs += ["-stream_loop", "-1", "-i", str(music)]
            filters.append(f"[1:a]volume={t.music_volume}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0[a]")
        out_name = f"{_slug(t.title)}.mp4"
        out = work / "final.mp4"
        args = [ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", *af_inputs]
        if vf:
            args += ["-vf", ",".join(vf)]
        if filters:
            args += ["-filter_complex", ";".join(filters), "-map", "0:v", "-map", "[a]"]
        args += [*(enc if vf else ["-c:v", "copy"]), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)]
        await _run(args, cwd=work)
        info = files.save_bytes(project_id, "exports", out_name, out.read_bytes())
        log(f"Vídeo pronto: {info.name}")
        return info.name
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _music_path(root: Path, name: str | None) -> Path | None:
    if not name:
        return None
    for folder in ("uploads", "audio"):
        p = root / folder / name
        if p.is_file():
            return p
    raise ProviderError(f"Trilha sonora não encontrada: {name}")


def _slug(title: str) -> str:
    s = re.sub(r"[^\w\s-]", "", title, flags=re.UNICODE).strip().replace(" ", "-")
    return (s or "video")[:60]
