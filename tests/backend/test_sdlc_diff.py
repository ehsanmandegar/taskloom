import asyncio
import subprocess

from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.app import main, services
from backend.app.models import AgentConfig, AgentResult, Change, SDLCProjectConfig, SDLCTask, TaskRepo, TaskState
from backend.app.sdlc_diff import MAX_BYTES, comparison
from backend.app.sdlc_runner import stage_changes, stage_snapshot


def task_with(changes):
    base = TaskState(id="t", task_id="t", branch="t", project_path=".", step="sdlc", status="queued")
    result = AgentResult(agent="backend", status="completed", changes=changes)
    return SDLCTask(base_task=base, title="Example", project_config_id="p", agent_results={"backend": result})


def test_stage_diff_survives_reload_and_is_private(tmp_path, monkeypatch):
    root = tmp_path.resolve()
    (root / "edit.py").write_bytes(b"keep\nold\n")
    (root / "gone.py").write_bytes(b"gone\n")
    before = stage_snapshot(root)
    (root / "edit.py").write_bytes(b"keep\nnew line\n")
    (root / "gone.py").unlink()
    (root / "new.py").write_bytes(b"hello\n")
    changes = stage_changes(root, before)
    (root / "edit.py").write_bytes(b"later")
    task = task_with(changes)
    manager = services.SDLCTaskManager(data_dir=root / "tasks")
    asyncio.run(manager.save_task(task))
    manager.active_tasks.clear()
    monkeypatch.setattr(main, "sdlc_task_manager", manager)
    monkeypatch.setattr(main, "_require_sdlc_access", lambda request, project: None)
    client = TestClient(main.app)
    url = "/api/sdlc/tasks/t/results/backend/changes/"
    assert "diff_snapshot" not in client.get("/api/sdlc/tasks/t").text
    assert "diff_snapshot" not in task.model_dump_json()
    assert "diff_snapshot" in task.model_dump_json(context={"task_storage": True})
    created, edited, deleted = [client.get(url + str(i)) for i in range(3)]
    assert created.json()["before"] == [] and created.json()["after"] == ["hello\n"]
    assert edited.json()["before"] == ["keep\n", "old\n"]
    assert edited.json()["after"] == ["keep\n", "new line\n"]
    assert edited.json()["blocks"] == [["equal", 0, 1, 0, 1], ["replace", 1, 2, 1, 2]]
    assert deleted.json()["before"] == ["gone\n"] and deleted.json()["after"] == []
    assert "no-store" in edited.headers["cache-control"]
    assert client.get(url + "-1").status_code == client.get(url + "3").status_code == 404

    def deny(request, project):
        assert project == "p"
        raise HTTPException(403)

    monkeypatch.setattr(main, "_require_sdlc_access", deny)
    assert client.get(url + "1").status_code == 403


def test_restricted_and_unavailable_previews(tmp_path):
    root = tmp_path.resolve()
    before = stage_snapshot(root)
    (root / ".env.local").write_bytes(b"private")
    (root / "image").write_bytes(b"\x00\x01")
    (root / "big").write_bytes(b"x" * (MAX_BYTES + 1))
    (root / "empty").touch()
    changes = stage_changes(root, before)
    task = task_with(changes)
    previews = {c.file: comparison(task, "backend", c, None) for c in changes}
    assert previews[".env.local"] == {"reason": "protected"}
    assert previews["image"] == {"reason": "binary"}
    assert previews["big"] == {"reason": "large"}
    assert previews["empty"]["after"] == []
    assert comparison(task, "backend", Change(file="../outside", description=""), None) == {"reason": "protected"}
    assert comparison(task, "backend", Change(file="old.py", description=""), None) == {"reason": "unavailable"}


def test_legacy_git_range_uses_stage_subdirectory_and_recorded_commits(tmp_path):
    root = tmp_path.resolve()
    def git(*args):
        return subprocess.check_output(["git", "-c", "user.name=Test", "-c", "user.email=t@example.org",
                                        *args], cwd=root, text=True).strip()

    git("init", "-q")
    folder = root / "src"
    folder.mkdir()
    target = folder / "edit.py"
    target.write_bytes(b"initial")
    git("add", ".")
    git("commit", "-qm", "base")
    base = git("rev-parse", "HEAD")
    target.write_bytes(b"committed")
    git("commit", "-qam", "task")
    target.write_bytes(b"unrelated")
    change = Change(file="edit.py", description="")
    task = task_with([change])
    task.repos[str(root)] = TaskRepo(path=str(root), branch="t", base_branch="sandbox",
                                     base_commit_sha=base, commit_sha=git("rev-parse", "HEAD"))
    project = SDLCProjectConfig(id="p", name="P", agents={"backend": AgentConfig(project_path=str(folder))})
    data = comparison(task, "backend", change, project)
    assert data["source"] == "git"
    assert data["before"] == ["initial"]
    assert data["after"] == ["committed"]


    # Without a published commit, only the matching task branch is usable.
    repo = task.repos[str(root)]
    repo.commit_sha = ""
    repo.branch = "not-checked-out"
    assert comparison(task, "backend", change, project) == {"reason": "unavailable"}
    repo.branch = git("branch", "--show-current")
    assert comparison(task, "backend", change, project)["after"] == ["unrelated"]
