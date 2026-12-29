"""Account-specific credentials. Only the server binds an authenticated user to a request."""
from contextlib import contextmanager
from contextvars import ContextVar

# Keep existing Git secrets accessible under the original per-user prefix.
class UserSecrets:
    """Namespace the existing integration stores. Never accept a key from an API client."""
    def __init__(self, store, user_id):
        self.store = store
        self.prefix = f"git-user:{user_id}:"

    def has(self, key):
        return self.store.has(self.prefix + key)

    def get(self, key):
        return self.store.get(self.prefix + key)

    def set(self, key, value):
        self.store.set(self.prefix + key, value)

    def delete(self, key):
        self.store.delete(self.prefix + key)


_actor = ContextVar("credential_owner", default=None)


@contextmanager
def as_user(store, user_id):
    marker = _actor.set(UserSecrets(store, user_id) if user_id else None)
    try:
        yield
    finally:
        _actor.reset(marker)



def active():
    return _actor.get()


AI_KEYS = {
    "openai": "OPENAI_API_KEY",
    "avalai": "AVALAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
    "codex": "CODEX_API_KEY",
    "claude": "CLAUDE_CODE_OAUTH_TOKEN",
    "anthropic_auth": "ANTHROPIC_AUTH_TOKEN",
}


def ai_key(name):
    store = active()
    if store and name in AI_KEYS:
        return store.get("ai:" + name) or ""
    return ""


def cli_keys(runtime, provider=""):
    """Build only the credential overrides for this CLI. Never mutate the server environment."""
    if not active():
        return {}
    if runtime == "codex":
        names = ("avalai",) if provider == "avalai" else ("openai", "codex") if provider else ("openai", "codex", "avalai")
    elif runtime == "claude":
        names = ("anthropic", "anthropic_auth", "claude") if provider != "avalai" else ()
    else:
        return {}
    return {AI_KEYS[name]: secret for name in names if (secret := ai_key(name))}
