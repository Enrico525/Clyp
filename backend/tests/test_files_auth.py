import pytest
from fastapi import HTTPException

from app.core.auth import current_user
from app.services.files import kind_of, safe_name


def test_safe_name_strips_paths_and_bad_chars():
    assert safe_name("../../etc/passwd") == "passwd"
    assert safe_name(r"C:\Users\x\clip.mp4") == "clip.mp4"
    assert safe_name('a<b>:c?.mp4') == "a_b__c_.mp4"
    with pytest.raises(HTTPException):
        safe_name("..")


def test_kind_of():
    assert kind_of("X.MP4") == "video"
    assert kind_of("voz.wav") == "audio"
    assert kind_of("cena.png") == "image"
    assert kind_of("virus.exe") is None


def test_auth_rejects_missing_and_garbage_tokens():
    for header in ("", "Basic abc", "Bearer not-a-jwt"):
        with pytest.raises(HTTPException) as e:
            current_user(header)
        assert e.value.status_code == 401
