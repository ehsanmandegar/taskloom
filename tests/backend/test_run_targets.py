import socket
import subprocess
import sys
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from backend.app import main, run_ports, run_processes
from backend.app.models import AgentConfig, SDLCProjectConfig, TaskRepo
from backend.app.services import SDLCProjectManager


def test_port_selection_and_static_wrappers(tmp_path):
    (tmp_path / "package.json").write_text('{"scripts":{"dev":"vite"}}')
    cmd, port, explicit = run_ports.plan("npm run dev", tmp_path, {18000})
    assert explicit and port > 18000 and cmd.endswith(f"-- --host 127.0.0.1 --port {port} --strictPort")
    cmd, port, explicit = run_ports.plan("python -m uvicorn app:app", tmp_path, set())
    assert explicit and cmd.endswith(f"--port {port}")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        (tmp_path / "run.cmd").write_text(f"call npm run dev -- --port {port} --strictPort")
        with pytest.raises(run_ports.RunConflict, match=str(port)):
            run_ports.plan("run.cmd", tmp_path, set())


def test_two_live_servers_and_duplicate_start(tmp_path):
    (tmp_path / "listen.py").write_text(
        "import socket, sys, os\n"
        "with socket.socket() as sock:\n"
        "    assert sys.argv[1] == os.environ['PORT'] == os.environ['TASKLOOM_PORT']\n"
        "    sock.bind(('127.0.0.1', int(sys.argv[1])))\n"
        "    sock.listen()\n"
        "    sock.settimeout(15)\n"
        "    sock.accept()[0].sendall(b'ok')\n")
    cmd = f'"{sys.executable}" listen.py {{port}}'
    try:
        first = run_processes.start("preview-a", "backend", cmd, str(tmp_path), {"task_id": "a"})
        again = run_processes.start("preview-a", "backend", cmd, str(tmp_path), {"task_id": "a"})
        assert first["pid"] == again["pid"]
        with pytest.raises(run_ports.RunConflict):
            run_processes.start("preview-a", "backend", cmd, str(tmp_path), {"task_id": "b"})
        with pytest.raises(run_ports.RunConflict, match="backend"):
            run_processes.start("preview-a", "frontend", "echo {backend_port}", str(tmp_path), {"task_id": "b"})
        second = run_processes.start("preview-b", "backend", cmd, str(tmp_path))
        assert first["port"] != second["port"]
        for proc in (first, second):
            deadline = time.monotonic() + 10
            while True:
                try:
                    with socket.create_connection(("127.0.0.1", proc["port"]), timeout=1) as conn:
                        assert conn.recv(2) == b"ok"
                        break
                except OSError:
                    if time.monotonic() > deadline:
                        raise
                    time.sleep(.05)
    finally:
        for project in ("preview-a", "preview-b"):
            run_processes.stop_project(project)


def test_select_registered_task_worktree_and_reject_stale_target(tmp_path, monkeypatch):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root, text=True).strip()

    root = tmp_path / "repo"
    root.mkdir()
    git("init", "-q", "-b", "main")
    git("-c", "user.name=Test", "-c", "user.email=t@example.org", "commit", "-qm", "base", "--allow-empty")
    tree = tmp_path / "linked"
    git("worktree", "add", "-q", "-b", "TASK-1", str(tree))
    manager = SDLCProjectManager(tmp_path / "projects")
    manager.save_project(SDLCProjectConfig(id="preview", name="Preview", agents={
        "backend": AgentConfig(project_path=str(root), run_command="echo hello")}))
    monkeypatch.setattr(main, "sdlc_project_manager", manager)
    monkeypatch.setattr(main.accounts, "auth_configured", lambda: False)
    repo = TaskRepo(path=str(root), worktree_path=str(tree), branch="TASK-1", base_branch="main")
    task = SimpleNamespace(project_config_id="preview", repos={str(root): repo})
    monkeypatch.setattr(main.sdlc_task_manager, "load_task", AsyncMock(return_value=task))
    client = TestClient(main.app)
    url = "/api/sdlc/projects/preview/agents/backend/run/"
    assert client.get(url + "target").json()["branch"] == "main"
    target = client.get(url + "target?task_id=TASK-1").json()
    assert target["branch"] == "TASK-1" and target["cwd"] == str(tree)
    assert client.post(url + "start", json={"task_id": "TASK-1", "expected_branch": "main"}).status_code == 409
    started = client.post(url + "start", json={"task_id": "TASK-1"}).json()
    assert started["cwd"] == str(tree) and started["commit"] == git("rev-parse", "HEAD")
    assert git("branch", "--show-current") == "main"
    task.project_config_id = "other"
    assert client.post(url + "start", json={"task_id": "TASK-1"}).status_code == 404
    task.project_config_id = "preview"
    repo.worktree_path = str(root)
    assert client.post(url + "start", json={"task_id": "TASK-1"}).status_code == 409
