"""Install AIFA profiles with Python 3.11+ and preserve existing Codex defaults."""
from pathlib import Path
import argparse
import datetime
import tomllib


def install(home, check=False):
    original = {}
    changes = {}

    def read(name):
        path = home / name
        original[name] = path.read_bytes() if path.exists() else None
        return original[name]

    for name in ("config.toml", "config-aifa.toml"):
        data = read(name)
        if data is None and name != "config.toml":
            continue
        text = data.decode("utf-8")
        expected = tomllib.loads(text)
        providers = expected["model_providers"]
        if "company" in providers:
            if "AIFA" in providers:
                raise ValueError("Both company and AIFA exist")
            providers["AIFA"] = providers.pop("company")
        providers["AIFA"]["name"] = "AIFA"
        if expected.get("model_provider") == "company":
            expected["model_provider"] = "AIFA"
        text = (text.replace("[model_providers.company]", "[model_providers.AIFA]")
                .replace("[model_providers.company.", "[model_providers.AIFA.")
                .replace('name = "AIFA LLM"', 'name = "AIFA"')
                .replace('model_provider = "company"', 'model_provider = "AIFA"'))
        if tomllib.loads(text) != expected:
            raise ValueError(f"Unexpected provider configuration in {name}")
        changes[name] = text.encode("utf-8")

    template = read("aifa.config.toml").decode("utf-8")
    template = template.replace('model_provider = "company"', 'model_provider = "AIFA"')
    for suffix, role in [("", "developer"), ("-junior", "developer"),
                         ("-assistance", "assistance"), ("-decider", "decider")]:
        name = f"aifa{suffix}.config.toml"
        if suffix:
            existing = read(name)
            if suffix == "-junior":
                if existing is None:
                    continue
                if existing != original["aifa.config.toml"]:
                    raise ValueError("Unexpected junior profile")
        profile = template.replace('"developer-model"', f'"{role}-model"')
        parsed = tomllib.loads(profile)
        if parsed["model"] != role + "-model" or parsed["model_provider"] != "AIFA":
            raise ValueError(f"Unexpected profile in {name}")
        changes[name] = profile.encode("utf-8")

    changes = {k: v for k, v in changes.items() if original[k] != v}
    print("Files to update:", ", ".join(changes) or "none")
    if check or not changes:
        return
    backup = home / datetime.datetime.now().strftime("aifa-backup-%Y%m%d-%H%M%S-%f")
    backup.mkdir()
    print("Backup:", backup)
    for name in changes:
        if original[name] is not None:
            (backup / name).write_bytes(original[name])
    written = []
    try:
        for name, data in changes.items():
            path = home / name
            if (path.read_bytes() if path.exists() else None) != original[name]:
                raise RuntimeError(f"{name} changed during installation")
            written.append(name)
            path.write_bytes(data)
            if path.read_bytes() != data:
                raise IOError(f"Failed to verify {name}")
    except Exception:
        for name in reversed(written):
            if original[name] is None:
                (home / name).unlink(missing_ok=True)
            else:
                (home / name).write_bytes(original[name])
        raise
    print("Installed AIFA profiles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    install(Path.home() / ".codex", parser.parse_args().check)
