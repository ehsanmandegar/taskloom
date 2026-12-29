"""Port planning for one Taskloom server. Called under the run registry lock."""
import json
import re
import socket
from pathlib import Path


class RunConflict(ValueError):
    pass


def _available(port, claimed):
    if port in claimed or not 1 <= port <= 65535:
        return False
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True


def _script(command, folder):
    """Inspect literal port flags in a local wrapper without evaluating the script."""
    match = re.fullmatch(r'(?i)(?:call\s+)?["\x27]?([^"&|<>;\x27]+?\.(?:bat|cmd|sh|ps1))["\x27]?', command)
    if match:
        path = (folder / match[1]).resolve()
        if path.is_relative_to(folder.resolve()) and path.is_file() and path.stat().st_size <= 65536:
            return path.read_text(encoding="utf-8", errors="replace")
    return ""


def plan(command: str, folder: Path, claimed: set[int]):
    """Return effective command, requested port and whether the port is explicit."""
    script = _script(command, folder)
    simple = not re.search(r'[&|;<>]', command)
    package = re.fullmatch(r'(?:npm|pnpm|yarn)(?: run)? (dev|start)', command)
    if package:
        try:
            script = json.loads((folder / "package.json").read_text(encoding="utf-8-sig"))["scripts"][package[1]]
        except (OSError, ValueError, KeyError, TypeError):
            script = ""
    if not isinstance(script, str):
        script = ""
    flags = r'(?i)(?:^|\s)(?:--port[= ]+|PORT=|runserver\s+(?:[\w.]+:)?)(\d{1,5})\b'
    fixed = set(map(int, re.findall(flags, command + " " + script)))
    if len(fixed) > 1:
        raise RunConflict("Multiple ports in one command. Configure each server as a separate stage.")
    if fixed:
        port = fixed.pop()
        if not _available(port, claimed):
            raise RunConflict(f"Port {port} is unavailable. Stop the other server or use {{port}} in the run command.")
        return command.replace("{port}", str(port)), port, True
    port = next((p for p in range(18000, 20000) if _available(p, claimed)), None)
    if port is None:
        raise RunConflict("No free preview port in 18000–19999.")
    if "{port}" in command:
        return command.replace("{port}", str(port)), port, True
    if "--port" in command or "--port" in script:
        return command, port, False
    if simple and re.search(r'(?:^|\s)uvicorn\s', command):
        return f"{command} --port {port}", port, True
    if simple and command.endswith("manage.py runserver"):
        return f"{command} 127.0.0.1:{port}", port, True
    if simple and (re.match(r'^(?:npx )?vite(?: |$)', command) or
                   (package and re.match(r'^vite(?: |$)', script))):
        separator = " --" if package and command.startswith("npm ") else ""
        host = "" if "--host" in command + script else " --host 127.0.0.1"
        return f"{command}{separator}{host} --port {port} --strictPort", port, True
    return command, port, False
