"""The shared GitHub account used by GitHub stages without a dedicated token."""
import json

from .git_flow import GitHubConnectionToken
from .sdlc_git import GitHubError, github_api
from .secret_store import SecretStore

CONNECTION_KEY = "integration:github"


def _connection(secrets: SecretStore) -> dict:
    saved = secrets.get(CONNECTION_KEY)
    return json.loads(saved) if saved else {}


def status(secrets: SecretStore) -> dict:
    saved = _connection(secrets)
    return {"username": saved.get("username", ""), "token_saved": bool(saved.get("token"))}


def token_for(secrets: SecretStore) -> str:
    token = _connection(secrets).get("token")
    return GitHubConnectionToken(token) if token else ""


async def connect(secrets: SecretStore, token: str) -> dict:
    new_token = token.strip()
    token = GitHubConnectionToken(new_token) if new_token else token_for(secrets)
    if not token:
        raise GitHubError("توکن دسترسی GitHub را وارد کنید.")
    if not token.isascii() or not token.isprintable() or " " in token:
        raise GitHubError("توکن GitHub نامعتبر است.")
    code, account = await github_api("GET", "/user", token)
    username = account.get("login") if isinstance(account, dict) else None
    if code == 401:
        raise GitHubError("توکن GitHub نامعتبر یا منقضی شده است.")
    if code != 200 or not username:
        raise GitHubError(f"بررسی اتصال GitHub ناموفق بود (HTTP {code}).")
    if new_token:
        secrets.set(CONNECTION_KEY, json.dumps({"username": username, "token": token}))
    return status(secrets)
