from app.services.hardware import parse_nvidia_smi, pick_profile


def test_parse_and_profile_gpu():
    gpus = parse_nvidia_smi("NVIDIA GeForce RTX 3060, 12288, 1341, 617.14\n")
    assert gpus[0].name == "NVIDIA GeForce RTX 3060"
    assert gpus[0].vram_total_mb == 12288
    assert pick_profile(gpus) == "gpu"


def test_small_gpu_or_none_is_cpu():
    assert pick_profile(parse_nvidia_smi("GTX 1660, 6144, 100, 550.0")) == "cpu"
    assert pick_profile([]) == "cpu"
    assert parse_nvidia_smi("garbage line") == []
