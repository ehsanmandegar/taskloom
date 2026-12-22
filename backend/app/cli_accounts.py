"""Bind SDLC discovery and CLI launches to the same server-side account."""
import os
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
from uuid import UUID

_user_home: ContextVar[Path | None] = ContextVar("sdlc_cli_home", default=None)


@contextmanager
def account_scope(user_id):
    root = os.getenv("TASKLOOM_CLI_USERS_DIR")
    if not root:
        yield
        return
    if not user_id:
        raise ValueError("A Taskloom account is required for personal CLI settings")
    token = _user_home.set(Path(root).resolve() / str(UUID(str(user_id))))
    try:
        yield
    finally:
        _user_home.reset(token)


def config_dir(provider: str) -> Path:
    folder = "." + provider
    home = _user_home.get()
    if home is not None:
        return home / folder
    key = "CODEX_HOME" if provider == "codex" else "CLAUDE_CONFIG_DIR"
    return Path(os.getenv(key) or Path.home() / folder)


def require_executor() -> None:
    if os.getenv("TASKLOOM_CLI_USERS_DIR") and _user_home.get() is None:
        raise RuntimeError("Start this stage from a signed-in Taskloom account")


def command_options(provider: str) -> dict:
    home = _user_home.get()
    if home is None:
        return {}
    if not config_dir(provider).is_dir():
        raise RuntimeError(f"No {provider} configuration for this Taskloom account")
    env = os.environ.copy()
    for name in ("OPENAI_API_KEY", "CODEX_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN",
                 "CLAUDE_CODE_OAUTH_TOKEN", "AVALAI_API_KEY"):
        env.pop(name, None)
    env.update(CODEX_HOME=str(home / ".codex"), CLAUDE_CONFIG_DIR=str(home / ".claude"))
    return {"env": env}
