import json

import pytest
from fastapi import HTTPException

from backend.app import codex_gateway as gateway


@pytest.fixture
def headers(monkeypatch, tmp_path):
    monkeypatch.setattr(gateway, "HOME", tmp_path)
    monkeypatch.setenv("TEST_AIFA", "company")
    (tmp_path / "config.toml").write_text("""
[model_providers.taskloom.http_headers]
x-taskloom-key = "local"
[model_providers.aifa]
env_key = "TEST_AIFA"
base_url = "https://example.invalid/v1"
""")
    (tmp_path / "taskloom-models.json").write_text(json.dumps({
        "taskloom_routes": {"gpt": "openai", "assistant": "aifa"}
    }))
    return {"x-taskloom-key": "local", "authorization": "Bearer personal",
            "chatgpt-account-id": "private"}


def test_credentials_stay_with_their_provider(headers):
    url, outgoing = gateway._target(headers, "assistant")
    assert url == "https://example.invalid/v1/responses"
    assert outgoing == {"Authorization": "Bearer company"}
    url, outgoing = gateway._target(headers, "gpt")
    assert url == gateway.OPENAI
    assert outgoing == {"authorization": "Bearer personal", "chatgpt-account-id": "private"}


def test_no_fallback_to_another_provider(headers):
    with pytest.raises(HTTPException) as error:
        gateway._target(headers, "unknown")
    assert error.value.status_code == 400
    with pytest.raises(HTTPException) as error:
        gateway._target({}, "assistant")
    assert error.value.status_code == 403
