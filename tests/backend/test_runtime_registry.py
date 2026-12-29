import asyncio
import time

from fastapi.testclient import TestClient

from backend.app.runtime_adapter import RuntimeAdapter, RuntimeInfo, RuntimeStatus
from backend.app.runtime_registry import RuntimeRegistry


class FakeAdapter(RuntimeAdapter):
    def __init__(self, runtime_id, delay=0.0, error=None):
        self._runtime_id = runtime_id
        self.delay = delay
        self.error = error
        self.calls = 0

    def runtime_id(self):
        return self._runtime_id

    def display_name(self):
        return f"{self._runtime_id} adapter"

    async def get_info(self):
        self.calls += 1
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return RuntimeInfo(
            runtime_id=self._runtime_id,
            display_name=self.display_name(),
            status=RuntimeStatus.available,
            version="1.0.0",
            executable_path="/usr/bin/fake",
            supported_providers=["openai"],
            capabilities={"streaming": True},
        )

    async def is_available(self):
        return True

    async def get_version(self):
        return "1.0.0"

    def validate_config(self, config):
        return True, ""

    def supported_providers(self):
        return ["openai"]

    async def execute(self, config, output_callback=None):
        raise NotImplementedError


def _registry_with(*adapters):
    registry = RuntimeRegistry()
    registry._adapters.clear()
    for adapter in adapters:
        registry.register(adapter)
    return registry


def test_get_all_info_probes_adapters_concurrently():
    registry = _registry_with(FakeAdapter("one", delay=0.4), FakeAdapter("two", delay=0.4))

    started = time.monotonic()
    infos = asyncio.run(registry.get_all_info())
    elapsed = time.monotonic() - started

    assert [info.runtime_id for info in infos] == ["one", "two"]
    assert all(info.status == RuntimeStatus.available for info in infos)
    assert elapsed < 0.7


def test_get_all_info_isolates_a_failing_adapter():
    registry = _registry_with(FakeAdapter("broken", error=RuntimeError("boom")), FakeAdapter("fine"))

    infos = asyncio.run(registry.get_all_info())

    by_id = {info.runtime_id: info for info in infos}
    assert by_id["broken"].status == RuntimeStatus.error
    assert "boom" in by_id["broken"].error_message
    assert by_id["fine"].status == RuntimeStatus.available


def test_get_all_info_times_out_a_hanging_adapter():
    registry = _registry_with(FakeAdapter("hanging", delay=5), FakeAdapter("fine"))
    registry._INFO_TIMEOUT_SECONDS = 0.2

    started = time.monotonic()
    infos = asyncio.run(registry.get_all_info())

    assert time.monotonic() - started < 1.0
    by_id = {info.runtime_id: info for info in infos}
    assert by_id["hanging"].status == RuntimeStatus.error
    assert "Timed out" in by_id["hanging"].error_message
    assert by_id["fine"].status == RuntimeStatus.available


def test_get_all_info_is_cached_until_cleared():
    adapter = FakeAdapter("one")
    registry = _registry_with(adapter)

    asyncio.run(registry.get_all_info())
    asyncio.run(registry.get_all_info())
    assert adapter.calls == 1

    registry.clear_info_cache()
    asyncio.run(registry.get_all_info())
    assert adapter.calls == 2


def test_runtimes_endpoint_keeps_response_schema(monkeypatch):
    from backend.app.main import app

    registry = _registry_with(FakeAdapter("codex"))
    monkeypatch.setattr("backend.app.runtime_registry.runtime_registry", registry)

    response = TestClient(app).get("/api/execution/runtimes")

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"runtimes"}
    assert len(body["runtimes"]) == 1
    runtime = body["runtimes"][0]
    expected_keys = {"id", "name", "status", "version", "executable", "supported_providers", "capabilities", "error"}
    assert set(runtime) == expected_keys
    assert runtime["id"] == "codex"
    assert runtime["status"] == "available"
    assert runtime["error"] is None
