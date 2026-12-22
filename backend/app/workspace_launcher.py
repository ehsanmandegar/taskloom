"""Open a saved stage folder in a desktop application."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Literal

WorkspaceTarget = Literal["folder", "vscode", "pycharm", "cmd"]
EDITOR_NAMES = {"vscode": "VS Code", "pycharm": "PyCharm"}


def windows_editor(target: WorkspaceTarget) -> Path | None:
    executable = "Code.exe" if target == "vscode" else "pycharm64.exe"
    if found := shutil.which(executable):
        return Path(found)
    if target == "vscode" and (launcher := shutil.which("code.cmd")):
        candidate = Path(launcher).parent.parent / executable
        if candidate.is_file():
            return candidate

    import winreg

    registry_key = rf"Software\Microsoft\Windows\CurrentVersion\App Paths\{executable}"
    for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        try:
            with winreg.OpenKey(root, registry_key) as key:
                path, _ = winreg.QueryValueEx(key, "")
                if isinstance(path, str):
                    candidate = Path(os.path.expandvars(path.strip('"')))
                    if candidate.is_file():
                        return candidate
        except OSError:
            continue

    roots = [Path(os.environ[name]) for name in ("ProgramFiles", "ProgramFiles(x86)") if os.environ.get(name)]
    local = os.environ.get("LOCALAPPDATA")
    if local:
        roots.insert(0, Path(local) / "Programs")
    for root in roots:
        if target == "vscode":
            candidates = [root / "Microsoft VS Code" / executable]
        else:
            installations = [*root.glob("PyCharm*"), *(root / "JetBrains").glob("PyCharm*")]
            candidates = [path / "bin" / executable for path in sorted(installations, reverse=True)]
        if candidate := next((path for path in candidates if path.is_file()), None):
            return candidate
    return None


def open_workspace(folder: Path, target: WorkspaceTarget) -> None:
    if target == "cmd":
        if os.name != "nt":
            raise FileNotFoundError("CMD")
        subprocess.Popen([str(Path(os.environ["SystemRoot"]) / "System32" / "cmd.exe"), "/d", "/k"],
                         cwd=str(folder), creationflags=subprocess.CREATE_NEW_CONSOLE)
        return
    if os.name == "nt":
        if target == "folder":
            os.startfile(str(folder), "open")
            return
        if not (editor := windows_editor(target)):
            raise FileNotFoundError(EDITOR_NAMES[target])
        args = [str(editor), str(folder)]
    elif sys.platform == "darwin":
        editor = {"vscode": "Visual Studio Code", "pycharm": "PyCharm"}.get(target)
        if editor and not any((root / f"{editor}.app").is_dir() for root in (Path("/Applications"), Path.home() / "Applications")):
            raise FileNotFoundError(EDITOR_NAMES[target])
        args = ["/usr/bin/open", *([] if editor is None else ["-a", editor]), str(folder)]
    else:
        executable = {"folder": "xdg-open", "vscode": "code", "pycharm": "pycharm"}[target]
        if not (launcher := shutil.which(executable)):
            raise FileNotFoundError(EDITOR_NAMES.get(target, executable))
        args = [launcher, str(folder)]
    subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
