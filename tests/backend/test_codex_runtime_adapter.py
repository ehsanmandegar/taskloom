import asyncio
import shutil
from pathlib import Path

from backend.app.codex_runtime_adapter import CodexRuntimeAdapter
from backend.app.runtime_adapter import ExecutionConfig, RuntimeStatus


def _codex_home(tmp_path, monkeypatch):
    codex_home = tmp_path / ".codex"
    codex_home.mkdir()
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: tmp_path))
    return codex_home


def _config(tmp_path, provider, model="developer-model"):
    return ExecutionConfig(workdir=tmp_path, prompt="Analyze the project", provider=provider, model=model, tools=[])


def test_provider_from_a_codex_profile_is_accepted_and_the_profile_is_used(tmp_path, monkeypatch):
    codex_home = _codex_home(tmp_path, monkeypatch)
    (codex_home / "aifa.config.toml").write_text(
        'model = "developer-model"\nmodel_provider = "company"\n', encoding="utf-8"
    )
    (codex_home / "config.toml").write_text(
        '[model_providers.company]\nbase_url = "https://example.test/v1"\n', encoding="utf-8"
    )
    adapter = CodexRuntimeAdapter()

    valid, error = adapter.validate_config(_config(tmp_path, "company"))
    assert valid, error
    assert "company" in adapter.supported_providers()

    args = adapter._build_command(_config(tmp_path, "company"))
    assert args[args.index("-p") + 1] == "aifa"


def test_provider_declared_in_codex_config_is_accepted(tmp_path, monkeypatch):
    codex_home = _codex_home(tmp_path, monkeypatch)
    (codex_home / "config.toml").write_text(
        '[model_providers.internal_gateway]\nbase_url = "https://example.test/v1"\n', encoding="utf-8"
    )
    adapter = CodexRuntimeAdapter()

    valid, error = adapter.validate_config(_config(tmp_path, "internal_gateway", model="some-model"))
    assert valid, error


def test_unknown_provider_is_still_rejected(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    adapter = CodexRuntimeAdapter()

    valid, error = adapter.validate_config(_config(tmp_path, "unknown-provider"))
    assert not valid
    assert "does not support provider" in error


def test_prompt_is_passed_over_stdin_instead_of_the_command_line(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    adapter = CodexRuntimeAdapter()
    prompt = "Project: work space (dws)\n" + ("Question line\n" * 2000)
    config = ExecutionConfig(
        workdir=tmp_path, prompt=prompt, provider="openai", model="gpt-6.2-sol", tools=[],
    )

    args = adapter._build_command(config)
    assert args[-2:] == ["--", "-"]
    assert prompt not in args

    captured = {}

    async def fake_command(cli_args, cwd, timeout=900, env=None, stdin_text=None):
        captured["args"] = cli_args
        captured["stdin_text"] = stdin_text
        return 0, "ok"

    monkeypatch.setattr("backend.app.codex_runtime_adapter.command", fake_command)
    result = asyncio.run(adapter.execute(config))

    assert result.success
    assert captured["args"][-2:] == ["--", "-"]
    assert captured["stdin_text"] == prompt


def test_json_event_stream_is_opt_in_and_keeps_the_stdin_prompt(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    adapter = CodexRuntimeAdapter()
    config = _config(tmp_path, "openai")

    assert "--json" not in adapter._build_command(config)

    config.runtime_specific_options["codex_json"] = True
    args = adapter._build_command(config)

    assert args[-3:] == ["--json", "--", "-"]
    assert config.prompt not in args


def _installed_codex(monkeypatch, version_output="codex-cli 0.179.0"):
    monkeypatch.setattr(shutil, "which", lambda name: "/usr/bin/codex" if name == "codex" else None)

    async def fake_command(cli_args, cwd, timeout=900, env=None, stdin_text=None):
        assert cli_args[-1] == "--version"
        return 0, version_output

    monkeypatch.setattr("backend.app.codex_runtime_adapter.command", fake_command)


def test_get_info_is_available_when_account_status_times_out(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    _installed_codex(monkeypatch)

    async def slow_account_status(timeout=20):
        await asyncio.sleep(10)
        raise RuntimeError("Codex App Server timed out while reading account status")

    monkeypatch.setattr("backend.app.codex_runtime_adapter.codex_account_status", slow_account_status)

    info = asyncio.run(asyncio.wait_for(CodexRuntimeAdapter().get_info(), timeout=1))

    assert info.status == RuntimeStatus.available
    assert info.version == "0.179.0"
    assert info.error_message == ""
    assert info.executable_path == "/usr/bin/codex"


def test_get_info_reports_not_installed_when_cli_is_missing(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    monkeypatch.setattr(shutil, "which", lambda name: None)

    info = asyncio.run(CodexRuntimeAdapter().get_info())

    assert info.status == RuntimeStatus.not_installed


def test_version_parsing_ignores_trailing_warnings(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    _installed_codex(
        monkeypatch,
        "codex-cli 0.179.0\nWARNING: failed to clean up stale arg0 temp dirs: codex-arg0XYZ\n",
    )

    info = asyncio.run(CodexRuntimeAdapter().get_info())

    assert info.status == RuntimeStatus.available
    assert info.version == "0.179.0"


def test_is_available_does_not_wait_for_the_app_server(tmp_path, monkeypatch):
    _codex_home(tmp_path, monkeypatch)
    monkeypatch.setattr(shutil, "which", lambda name: "/usr/bin/codex" if name == "codex" else None)

    async def failing_account_status(timeout=20):
        raise RuntimeError("Codex App Server timed out while reading account status")

    monkeypatch.setattr("backend.app.codex_runtime_adapter.codex_account_status", failing_account_status)

    assert asyncio.run(CodexRuntimeAdapter().is_available()) is True
