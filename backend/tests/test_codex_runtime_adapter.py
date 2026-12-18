import asyncio
from pathlib import Path

from backend.app.codex_runtime_adapter import CodexRuntimeAdapter
from backend.app.runtime_adapter import ExecutionConfig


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
