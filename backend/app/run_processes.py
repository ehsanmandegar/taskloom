"""Long-running "Run" processes of SDLC stages.

Two kinds, one per (project, stage):
  * a plain shell command (`npm run dev`) started by the ▶ button, and
  * an agent run: Claude Code follows the stage's RUN_TEST.md / RUN_REAL.md guide. Servers the agent
    starts are detached from it, so it records their PIDs in `pid_file`; stopping kills those too.

Output is kept in a bounded buffer so the dashboard can show it. The processes belong to the Taskloom
server: they are stopped on shutdown (stop_all).
"""
from __future__ import annotations

import codecs
import json
import os
import subprocess
import sys
import threading
import uuid

from . import live, run_ports
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from .process_tools import kill_process_tree, process_image

MAX_LOG_LINES = 400


def format_claude_event(line: str) -> str:
    """Turn one Claude Code stream-json line into readable log text ('' to skip it)."""
    try:
        event = json.loads(line)
    except json.JSONDecodeError:
        return line
    if not isinstance(event, dict):
        return line
    kind = event.get("type")
    if kind == "assistant":
        parts = []
        for block in (event.get("message") or {}).get("content") or []:
            if block.get("type") == "text" and block.get("text", "").strip():
                parts.append(block["text"].strip())
            elif block.get("type") == "tool_use":
                args = block.get("input") or {}
                detail = args.get("command") or args.get("file_path") or args.get("path") or ""
                parts.append(f"$ {block.get('name')}: {detail}".rstrip(": ").strip())
        return "\n".join(parts)
    if kind == "result":
        return f"--- {'ERROR' if event.get('is_error') else 'DONE'}: {str(event.get('result') or '').strip()}"
    return ""


class RunProcess:
    def __init__(self, key: str, label: str, args: list[str] | str, cwd: str, *, mode: str = "command",
                 stdin_text: str | None = None, pid_file: Path | None = None,
                 formatter: Callable[[str], str] | None = None, then_run: str = "",
                 target: dict | None = None) -> None:
        self.target = target or {}
        self.port = None
        self.explicit_port = False
        env = os.environ.copy()
        for name in ("GITHUB_TOKEN", "GH_TOKEN", "GITLAB_TOKEN", "GL_TOKEN", "TASKLOOM_SUPERADMIN_PASSWORD"):
            env.pop(name, None)
        if mode in ("command", "bootstrap", "real"):
            claimed = {p.port for p in _processes.values() if p.port and p.running}
            raw = then_run or (args if isinstance(args, str) else "")
            project, _, stage = key.rpartition("/")
            if stage != "backend":
                backend = _processes.get(_key(project, "backend"))
                if (backend and backend.port and backend.running
                        and backend.target.get("task_id") == self.target.get("task_id")):
                    env["TASKLOOM_BACKEND_PORT"] = str(backend.port)
                    raw = raw.replace("{backend_port}", str(backend.port))
                elif "{backend_port}" in raw:
                    raise run_ports.RunConflict("Start the backend for this project and task first.")
            effective, self.port, self.explicit_port = run_ports.plan(raw, Path(cwd), claimed)
            env.update(PORT=str(self.port), TASKLOOM_PORT=str(self.port), HOST="127.0.0.1",
                       UVICORN_HOST="127.0.0.1", UVICORN_PORT=str(self.port))
            if then_run:
                then_run = effective
            elif isinstance(args, str):
                args = effective
            elif stdin_text:
                stdin_text += f"\nUse only 127.0.0.1:{self.port} for this server. If unavailable, report the error."
        self.key = key
        self.label = label
        self.mode = mode
        self.cwd = cwd
        self.pid_file = pid_file
        self.formatter = formatter
        self.started_at = datetime.now(timezone.utc).isoformat()
        self.lines: deque[str] = deque(maxlen=MAX_LOG_LINES)
        self.interactive = mode in ("setup", "bootstrap", "command") and stdin_text is None
        self.phase = "install" if mode == "setup" or then_run else "run"
        self._marker = ""
        if then_run:
            self._marker = "TASKLOOM_RUN_" + uuid.uuid4().hex
            args = f"({args}) && echo {self._marker} && ({then_run})"
        self._output = ""
        self._input_lock = threading.Lock()
        self._finished = False
        self._stopped = False
        if pid_file:
            pid_file.parent.mkdir(parents=True, exist_ok=True)
            pid_file.unlink(missing_ok=True)
        kwargs: dict = {}
        if sys.platform == "win32":
            kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        else:
            kwargs["start_new_session"] = True
        self.proc = subprocess.Popen(
            args, shell=isinstance(args, str), cwd=cwd, env=env,
            stdin=subprocess.PIPE if self.interactive or stdin_text is not None else subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, encoding="utf-8", errors="replace", **kwargs,
        )
        if stdin_text is not None:
            assert self.proc.stdin is not None
            try:
                self.proc.stdin.write(stdin_text)
                self.proc.stdin.close()
            except OSError:
                pass
        threading.Thread(target=self._pump, daemon=True).start()

    def _pump(self) -> None:
        assert self.proc.stdout is not None
        if self.interactive:
            self._pump_terminal()
            return
        for raw in self.proc.stdout:
            line = raw.rstrip("\n")
            text = self.formatter(line) if self.formatter else line
            if text:
                self.lines.extend(text.split("\n"))
                live.publish("log", project=self.key.rsplit("/", 1)[0])
        self.proc.wait()
        self._finished = True
        live.publish("runs", project=self.key.rsplit("/", 1)[0])

    def _pump_terminal(self) -> None:
        # Prompts often have no trailing newline. Decode whole chunks, including
        # UTF-8 characters split across pipe reads, and keep a bounded tail.
        decoder = codecs.getincrementaldecoder("utf-8")("replace")
        stream = self.proc.stdout.buffer
        project = self.key.rsplit("/", 1)[0]
        while True:
            chunk = stream.read1(8192)
            output = self._output + decoder.decode(chunk, final=not chunk)
            if self._marker and self._marker in output:
                output = output.replace(self._marker, "")
                self.phase = "run"
                self._marker = ""
            self._output = "\n".join(output[-65536:].split("\n")[-MAX_LOG_LINES:])
            if not chunk:
                break
            live.publish("log", project=project)
        self.proc.wait()
        try:
            self.proc.stdin.close()
        except OSError:
            pass
        self._finished = True
        live.publish("runs", project=project)

    def send_line(self, line: str) -> None:
        with self._input_lock:
            if not self.interactive or self.proc.poll() is not None:
                raise ValueError("This process is not accepting input")
            self.proc.stdin.write(line + "\n")
            self.proc.stdin.flush()

    def _detached_pids(self) -> list[int]:
        """PIDs the agent recorded for servers it left running."""
        if not self.pid_file or not self.pid_file.is_file():
            return []
        pids = []
        for token in self.pid_file.read_text(encoding="utf-8", errors="replace").split():
            if token.isdigit() and int(token) > 0:
                pids.append(int(token))
        return [pid for pid in pids if process_image(pid)]

    @property
    def running(self) -> bool:
        return self.proc.poll() is None or bool(self._detached_pids())

    def stop(self) -> None:
        self._stopped = self._stopped or self.running
        for pid in self._detached_pids():
            kill_process_tree(pid)
        if self.proc.poll() is None:
            kill_process_tree(self.proc.pid)
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
        if self.pid_file:
            self.pid_file.unlink(missing_ok=True)

    def status(self) -> dict:
        code = self.proc.poll()
        detached = self._detached_pids()
        return {
            "running": code is None or bool(detached),
            "agent_running": code is None,
            "detached_pids": detached,
            "exit_code": code,
            "pid": self.proc.pid,
            "mode": self.mode,
            "phase": self.phase,
            "interactive": self.interactive and code is None,
            "finished": self._finished,
            "stopped": self._stopped,
            "command": self.label,
            "cwd": self.cwd,
            "port": self.port,
            "port_explicit": self.explicit_port,
            **self.target,
            "started_at": self.started_at,
            "log": self._output if self.interactive else "\n".join(self.lines),
        }


_processes: dict[str, RunProcess] = {}
_lock = threading.Lock()


def _key(project_id: str, stage: str) -> str:
    return f"{project_id}/{stage}"


def start(project_id: str, stage: str, command: str, cwd: str, target=None) -> dict:
    """Start the stage's plain command; an already running one is left alone (idempotent)."""
    return start_process(project_id, stage, lambda key: RunProcess(key, command, command, cwd, target=target),
                         repeat_command=(command, cwd, target or {}))


def start_process(project_id: str, stage: str, factory: Callable[[str], RunProcess], *, repeat_command=None) -> dict:
    key = _key(project_id, stage)
    with _lock:
        current = _processes.get(key)
        if current and current.running:
            if current.mode != "command" or repeat_command != (current.label, current.cwd, current.target):
                raise run_ports.RunConflict("Another run is active for this stage. Stop it before changing the target.")
            return current.status()
        run = factory(key)
        _processes[key] = run
        live.publish("runs", project=project_id)
        return run.status()


def send_line(project_id: str, stage: str, started_at: str, line: str) -> None:
    with _lock:
        run = _processes.get(_key(project_id, stage))
    if not run or run.started_at != started_at:
        raise ValueError("The selected process has ended or changed")
    run.send_line(line)


def stop(project_id: str, stage: str, started_at: str | None = None) -> dict:
    with _lock:
        run = _processes.get(_key(project_id, stage))
    if run:
        if started_at and started_at != run.started_at:
            raise ValueError("The selected process has changed")
        run.stop()
        live.publish("runs", project=project_id)
        return run.status()
    return {"running": False}


def status(project_id: str, stage: str) -> dict:
    with _lock:
        run = _processes.get(_key(project_id, stage))
    return run.status() if run else {"running": False}


def project_status(project_id: str) -> dict:
    prefix = project_id + "/"
    with _lock:
        rows = [(k[len(prefix):], v) for k, v in _processes.items() if k.rpartition("/")[0] == project_id]
    return {stage: run.status() for stage, run in rows}


def running_stages(project_id: str) -> list[str]:
    prefix = f"{project_id}/"
    with _lock:
        return [k[len(prefix):] for k, p in _processes.items() if k.startswith(prefix) and p.running]


def stop_project(project_id: str) -> None:
    for stage in running_stages(project_id):
        stop(project_id, stage)


def stop_all() -> None:
    with _lock:
        runs = list(_processes.values())
    for run in runs:
        run.stop()
