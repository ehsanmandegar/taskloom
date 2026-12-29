import asyncio
import json
import threading
import urllib.error

import pytest

from backend.app.ollama_runtime_adapter import OllamaRuntimeAdapter
from backend.app.runtime_adapter import RuntimeStatus


class FakeResponse:
    def __init__(self, payload):
        self._body = json.dumps(payload).encode("utf-8")

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _adapter():
    return OllamaRuntimeAdapter(base_url="http://127.0.0.1:11434")


def _patch_urlopen(monkeypatch, handler):
    monkeypatch.setattr("backend.app.ollama_runtime_adapter.urllib.request.urlopen", handler)


def _unreachable(monkeypatch):
    def refuse(*args, **kwargs):
        raise urllib.error.URLError("Connection refused")

    _patch_urlopen(monkeypatch, refuse)


def _serving(monkeypatch):
    def respond(request, timeout=None):
        if request.full_url.endswith("/api/version"):
            return FakeResponse({"version": "0.5.7"})
        if request.full_url.endswith("/api/tags"):
            return FakeResponse({"models": [{"name": "qwen3:4b"}]})
        raise AssertionError(f"Unexpected Ollama request: {request.full_url}")

    _patch_urlopen(monkeypatch, respond)


def test_unreachable_ollama_is_not_reported_as_available(monkeypatch):
    _unreachable(monkeypatch)

    info = asyncio.run(_adapter().get_info())

    assert info.status != RuntimeStatus.available
    assert info.status == RuntimeStatus.error
    assert info.version == ""
    assert "http://127.0.0.1:11434" in info.error_message
    assert "Connection refused" in info.error_message


def test_unreachable_ollama_is_not_available(monkeypatch):
    _unreachable(monkeypatch)

    assert asyncio.run(_adapter().is_available()) is False


def test_get_version_does_not_hide_connection_errors(monkeypatch):
    _unreachable(monkeypatch)

    with pytest.raises(urllib.error.URLError):
        asyncio.run(_adapter().get_version())


def test_reachable_ollama_is_available_with_version(monkeypatch):
    _serving(monkeypatch)
    adapter = _adapter()

    info = asyncio.run(adapter.get_info())

    assert info.status == RuntimeStatus.available
    assert info.version == "0.5.7"
    assert info.error_message == ""
    assert adapter._cached_models == ["qwen3:4b"]


def test_reachable_ollama_is_available(monkeypatch):
    _serving(monkeypatch)

    assert asyncio.run(_adapter().is_available()) is True


def test_older_ollama_without_version_endpoint_is_still_available(monkeypatch):
    def respond(request, timeout=None):
        if request.full_url.endswith("/api/version"):
            raise urllib.error.HTTPError(request.full_url, 404, "Not Found", {}, None)
        return FakeResponse({"models": []})

    _patch_urlopen(monkeypatch, respond)

    info = asyncio.run(_adapter().get_info())

    assert info.status == RuntimeStatus.available
    assert info.version == "unknown"


def test_probe_runs_off_the_event_loop(monkeypatch):
    worker_threads = []

    def respond(request, timeout=None):
        worker_threads.append(threading.current_thread() is threading.main_thread())
        return FakeResponse({"version": "0.5.7", "models": []})

    _patch_urlopen(monkeypatch, respond)

    asyncio.run(_adapter().get_info())

    assert worker_threads
    assert not any(worker_threads)
