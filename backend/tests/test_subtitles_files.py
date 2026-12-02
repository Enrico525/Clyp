import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.providers.base import Segment
from app.providers.comfyui import txt2img_workflow
from app.services import files
from app.services.subtitles import to_srt, to_vtt


def test_srt_and_vtt_timestamps():
    segs = [Segment(0.0, 2.5, "Olá"), Segment(3661.007, 3662.0, "fim"), Segment(4, 5, "")]
    assert to_srt(segs) == "1\n00:00:00,000 --> 00:00:02,500\nOlá\n\n2\n01:01:01,007 --> 01:01:02,000\nfim\n"
    assert to_vtt(segs).startswith("WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nOlá\n")


def test_resolve_blocks_traversal(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "storage_dir", tmp_path)
    pid = "11111111-1111-1111-1111-111111111111"
    info = files.save_bytes(pid, "generated", "a.png", b"x")
    assert files.resolve(pid, "generated", info.name).read_bytes() == b"x"
    assert files.save_bytes(pid, "generated", "a.png", b"y").name == "a (1).png"
    assert files.save_bytes(pid, "generated", "a.png", b"z", overwrite=True).name == "a.png"
    assert files.resolve(pid, "generated", "a.png").read_bytes() == b"z"
    # caminho no nome é descartado: continua dentro de generated/
    assert files.resolve(pid, "generated", "../uploads/a.png").parent.name == "generated"
    for folder, name in [("..", "a.png"), ("projects", "a.png"), ("generated", "nao-existe.png")]:
        with pytest.raises(HTTPException):
            files.resolve(pid, folder, name)


def test_workflow_wires_checkpoint_and_size():
    wf = txt2img_workflow("gato", "sd_xl_base_1.0.safetensors", 768, 1344, "", 42)
    assert wf["4"]["inputs"]["ckpt_name"] == "sd_xl_base_1.0.safetensors"
    assert (wf["5"]["inputs"]["width"], wf["5"]["inputs"]["height"]) == (768, 1344)
    assert wf["3"]["inputs"]["seed"] == 42
