"""Keep the test suite on local file storage.

The shared PostgreSQL database (TASKLOOM_STORAGE=postgres in .env) is for the
running app. Tests must never read or write that data, so storage is pinned to
files before any app module loads .env.
"""
import os

os.environ["TASKLOOM_STORAGE"] = "file"

if os.name == "nt":
    import uuid
    import pytest

    @pytest.fixture(autouse=True)
    def isolated_windows_credentials(monkeypatch):
        """Keep real Credential Manager tests separate from user entries and clean up."""
        from backend.app.secret_store import SecretStore, windows_credentials

        prefix = f"Taskloom-test:{uuid.uuid4().hex}:"
        original = SecretStore._target
        targets = set()

        def target(store, name):
            key = prefix + original(store, name)
            targets.add(key)
            return key

        monkeypatch.setattr(SecretStore, "_target", target)
        yield
        for key in targets:
            windows_credentials.delete(key)
