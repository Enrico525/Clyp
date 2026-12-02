from app.services.planner import Plan, build_prompt, scene_count
from app.services.render import motion_filter, split_sentences, subtitle_segments
from app.services.timeline import Scene, Timeline, scene_duration, total_duration


def test_scene_duration_uses_narration_plus_breath_or_minimum():
    assert scene_duration(Scene(audio_duration=6.0)) == 6.5
    assert scene_duration(Scene(audio_duration=1.0, min_duration=3)) == 3.0
    assert scene_duration(Scene()) == 3.0
    assert total_duration(Timeline(scenes=[Scene(audio_duration=6.0), Scene()])) == 9.5


def test_split_sentences_keeps_lines_short():
    out = split_sentences("Roma nasceu. Cresceu! " + " ".join(["palavra"] * 30) + ".")
    assert out[:2] == ["Roma nasceu.", "Cresceu!"]
    assert all(len(x.split()) <= 12 for x in out)


def test_subtitles_follow_scene_timing_with_crossfade():
    t = Timeline(scenes=[
        Scene(narration="Primeira frase. Segunda frase.", audio_duration=4.0),
        Scene(narration="Terceira.", audio_duration=2.0),
    ])
    segs = subtitle_segments(t, xfade=0.5)
    assert [s.text for s in segs] == ["Primeira frase.", "Segunda frase.", "Terceira."]
    assert segs[0].start == 0.1 and segs[1].end <= 4.1 + 1e-6
    assert segs[2].start == round(4.5 - 0.5 + 0.1, 3)  # cena 2 começa em dur(4,5) - xfade


def test_motion_filter_outputs_exact_frames_and_size():
    f = motion_filter("zoom_in", 1080, 1920, 150)
    assert "d=150" in f and "s=1080x1920" in f and "fps=30" in f


def test_planner_prompt_and_schema():
    assert scene_count(60) == 10 and scene_count(5) == 2 and scene_count(600) == 20
    assert "exatamente 10 cenas" in build_prompt("Império Romano", 60)
    p = Plan.model_validate_json('{"title":"T","scenes":[{"narration":"Olá","visual_prompt":"a red sky"}]}')
    assert p.scenes[0].visual_prompt == "a red sky"
