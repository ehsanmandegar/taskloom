"""
Execution Combos - Catalog of runtime+model combinations.

A "combo" answers the user's question "who writes the code?": a runtime
(codex, claude, opencode, hermes) combined with a concrete model, where the
model may come from the runtime's own account (App Server), a local Ollama
instance, or a gateway such as AvalAI.

Discovery sources:
- ~/.codex/*.config.toml     codex profiles (model + model_provider pairs)
- Codex App Server           the account's built-in models
- Ollama (localhost:11434)  local models, for codex/opencode/hermes/native
- `opencode models`          every provider/model opencode knows about
- Claude Code                 its well-known model aliases

Combos that need a credential (AVALAI_API_KEY) are still listed but flagged
`available: false` with a hint, so the UI can explain what is missing.
"""

from __future__ import annotations

import os
import shutil
import time
from pathlib import Path
from typing import Optional

from .services import command

AVALAI_ANTHROPIC_BASE_URL = "https://api.avalai.ir/anthropic"

CLAUDE_MODELS = [
    {"model": "sonnet", "label": "claude · sonnet"},
    {"model": "haiku", "label": "claude · haiku"},
    {"model": "opus", "label": "claude · opus"},
]

_combo_cache: Optional[dict] = None
_combo_cache_at: float = 0.0
_COMBO_CACHE_TTL = 30.0


def codex_profile_entries() -> list[dict]:
    """Parse ~/.codex/*.config.toml into (profile, model, provider) entries."""
    try:
        import tomllib
    except ImportError:  # Python < 3.11
        return []
    from .cli_accounts import config_dir
    codex_home = config_dir("codex")
    if not codex_home.is_dir():
        return []
    entries = []
    for config_file in sorted(codex_home.glob("*.config.toml")):
        name = config_file.name[: -len(".config.toml")]
        try:
            with open(config_file, "rb") as handle:
                data = tomllib.load(handle)
        except Exception:
            continue
        model = str(data.get("model", "")).strip()
        provider = str(data.get("model_provider", "")).strip()
        if not model:
            continue
        entries.append(
            {
                "profile": name,
                "model": model,
                "model_provider": provider or "openai",
            }
        )
    return entries


async def _codex_app_server_models() -> list[str]:
    """Models attached to the user's Codex account (App Server)."""
    try:
        from .services import codex_account_status

        account = await codex_account_status(timeout=10)
        models = account.get("models", [])
        return [
            m.get("model") or m.get("id")
            for m in models
            if (m.get("model") or m.get("id"))
        ]
    except Exception:
        return []


async def _ollama_model_names() -> list[str]:
    """Local Ollama model names (includes -16k context variants)."""
    try:
        from .services import OllamaDiscoveryService  # type: ignore

        discovery = OllamaDiscoveryService()
        models = await discovery.list_models()
        return [m.name for m in models]
    except Exception:
        pass
    # Fallback: query the Ollama HTTP API directly.
    try:
        import json
        import urllib.request

        request = urllib.request.Request(
            "http://localhost:11434/api/tags",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=5) as response:
            payload = json.loads(response.read().decode("utf-8"))
        return [entry["name"] for entry in payload.get("models", [])]
    except Exception:
        return []


async def _opencode_models() -> list[str]:
    """`opencode models` output: one provider/model id per line."""
    if not shutil.which("opencode"):
        return []
    try:
        code, output = await command(["opencode", "models"], Path.cwd(), timeout=20)
    except Exception:
        return []
    if code != 0:
        return []
    return [
        line.strip()
        for line in output.splitlines()
        if line.strip() and "/" in line.strip() and " " not in line.strip()
    ]


def _avalai_key() -> str:
    return os.environ.get("AVALAI_API_KEY", "").strip()


def _combo_id(runtime: str, model: str, profile: Optional[str] = None) -> str:
    if profile:
        return f"{runtime}:{profile}:{model}"
    return f"{runtime}:{model}"


async def list_execution_combos(force_refresh: bool = False) -> dict:
    """
    Build the full combo catalog.

    Returns:
        dict: {"combos": [...], "generated_at": epoch, "notes": [...]}
    """
    global _combo_cache, _combo_cache_at

    now = time.time()
    if (
        not force_refresh
        and _combo_cache is not None
        and now - _combo_cache_at < _COMBO_CACHE_TTL
    ):
        return _combo_cache

    notes = []
    combos: list[dict] = []

    # ---------- Codex ----------
    if shutil.which("codex"):
        seen_codex = set()

        # Profile-based combos (local Ollama models, AvalAI, ...)
        for entry in codex_profile_entries():
            provider = entry["model_provider"]
            is_ollama = provider == "ollama"
            is_avalai = provider == "avalai"
            available = True
            if is_avalai and not _avalai_key():
                available = False
            label_model = entry["model"]
            suffix = {"ollama": "local", "avalai": "AvalAI"}.get(provider, provider)
            combo = {
                "id": _combo_id("codex", entry["model"], entry["profile"]),
                "runtime": "codex",
                "runtime_name": "Codex CLI",
                "provider": "ollama" if is_ollama else ("avalai" if is_avalai else provider),
                "model": entry["model"],
                "codex_profile": entry["profile"],
                "label": f"codex · {label_model} ({suffix})",
                "source": "codex_profile",
                "available": available,
                "requires": "AVALAI_API_KEY" if (is_avalai and not available) else "",
            }
            key = (combo["runtime"], combo["model"], combo.get("codex_profile"))
            seen_codex.add(key)
            combos.append(combo)

        # App Server (account) models
        for model in await _codex_app_server_models():
            key = ("codex", model, None)
            if key in seen_codex or any(
                c["model"] == model and c["runtime"] == "codex" for c in combos
            ):
                continue
            combos.append(
                {
                    "id": _combo_id("codex", model),
                    "runtime": "codex",
                    "runtime_name": "Codex CLI",
                    "provider": "openai",
                    "model": model,
                    "codex_profile": "",
                    "label": f"codex · {model} (OpenAI account)",
                    "source": "codex_app_server",
                    "available": True,
                    "requires": "",
                }
            )
    else:
        notes.append("codex CLI not installed")

    # ---------- Claude ----------
    if shutil.which("claude"):
        for entry in CLAUDE_MODELS:
            combos.append(
                {
                    "id": _combo_id("claude", entry["model"]),
                    "runtime": "claude",
                    "runtime_name": "Claude Code",
                    "provider": "claude",
                    "model": entry["model"],
                    "codex_profile": "",
                    "label": entry["label"],
                    "source": "claude_builtin",
                    "available": True,
                    "requires": "",
                }
            )
        if _avalai_key():
            combos.append(
                {
                    "id": _combo_id("claude", "sonnet", "avalai"),
                    "runtime": "claude",
                    "runtime_name": "Claude Code",
                    "provider": "avalai",
                    "model": "sonnet",
                    "codex_profile": "",
                    "label": "claude · sonnet (AvalAI)",
                    "source": "claude_avalai",
                    "available": True,
                    "requires": "",
                }
            )
            combos.append(
                {
                    "id": _combo_id("claude", "haiku", "avalai"),
                    "runtime": "claude",
                    "runtime_name": "Claude Code",
                    "provider": "avalai",
                    "model": "haiku",
                    "codex_profile": "",
                    "label": "claude · haiku (AvalAI)",
                    "source": "claude_avalai",
                    "available": True,
                    "requires": "",
                }
            )
        else:
            notes.append("claude·AvalAI combo hidden: AVALAI_API_KEY not set")
    else:
        notes.append("claude CLI not installed")

    # ---------- OpenCode ----------
    if shutil.which("opencode"):
        for model in await _opencode_models():
            provider = model.split("/", 1)[0]
            if provider == "opencode":
                suffix = "free"
            elif provider == "ollama":
                suffix = "local"
            else:
                suffix = provider
            combos.append(
                {
                    "id": _combo_id("opencode", model),
                    "runtime": "opencode",
                    "runtime_name": "OpenCode",
                    "provider": "ollama" if provider == "ollama" else "openai_compatible",
                    "model": model,
                    "codex_profile": "",
                    "label": f"opencode · {model.split('/', 1)[1]} ({suffix})",
                    "source": "opencode_models",
                    "available": True,
                    "requires": "",
                }
            )
    else:
        notes.append("opencode CLI not installed")

    # ---------- Hermes ----------
    if shutil.which("hermes"):
        for model in await _ollama_model_names():
            combos.append(
                {
                    "id": _combo_id("hermes", model),
                    "runtime": "hermes",
                    "runtime_name": "Hermes Agent",
                    "provider": "ollama",
                    "model": model,
                    "codex_profile": "",
                    "label": f"hermes · {model} (local)",
                    "source": "hermes_ollama",
                    "available": True,
                    "requires": "",
                }
            )
    else:
        notes.append("hermes CLI not installed")

    # ---------- Native (Ollama direct) ----------
    for model in await _ollama_model_names():
        combos.append(
            {
                "id": _combo_id("native", model),
                "runtime": "native",
                "runtime_name": "Taskloom Native (Ollama API)",
                "provider": "ollama",
                "model": model,
                "codex_profile": "",
                "label": f"native · {model} (local)",
                "source": "native_ollama",
                "available": True,
                "requires": "",
            }
        )

    result = {"combos": combos, "generated_at": now, "notes": notes}
    _combo_cache = result
    _combo_cache_at = now
    return result


def apply_combo_env(runtime_id: str, provider: str, options: dict) -> dict:
    """
    Inject any environment variables a combo needs into the child process.

    Called by the execution manager before launching a CLI runtime:
    - claude + avalai  ->  ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN
    - codex  + avalai  ->  AVALAI_API_KEY (consumed by the codex profile)
    """
    env = dict(options.get("env") or {})
    key = _avalai_key()
    if provider == "avalai" and key:
        env.setdefault("AVALAI_API_KEY", key)
        if runtime_id == "claude":
            env.setdefault("ANTHROPIC_BASE_URL", AVALAI_ANTHROPIC_BASE_URL)
            env.setdefault("ANTHROPIC_AUTH_TOKEN", key)
            env.setdefault("ANTHROPIC_API_KEY", key)
    options["env"] = env
    return options
