"""Git branches and GitHub publishing for SDLC tasks.

New SDLC tasks use one worktree per repository and task branch. Split tasks publish
each completed part before continuing to the next one.
GitHub tokens are used per request and never written to disk or to a Git remote.
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path

from .git_flow import (  # noqa: F401  (auth_args / redact_auth are re-exported for existing callers)
    DEVELOP, SANDBOX, GitHubConnectionToken, GitLabConnectionToken, GitRepo, assert_not_protected, auth_args, commit_task_work, create_task_branch, redact_auth,
    task_branch_name,
)
from .models import SDLCTask, TaskRepo
from .services import command, task_branch_preflight

GITHUB_API = "https://api.github.com"
_GITHUB_URL = re.compile(r"^(?:https://(?:[^@/]+@)?github\.com/|git@github\.com:)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$")


class GitHubError(RuntimeError):
    pass


def task_branch(task: SDLCTask, strategy: str = "multi_repository", stage: str = "") -> str:
    """The task's branch: its identifier (STSC-1001) in multi-repo, {id}-{stage} in monorepo.
    
    Tasks created by older versions keep the branch recorded in `task.repos` (see prepare_task_branch).
    
    Args:
        task: The SDLC task
        strategy: "monorepo" or "multi_repository"
        stage: Stage name (required for monorepo mode)
    """
    if task.jira_issue_key and stage:
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*-[0-9]+", task.jira_issue_key):
            raise ValueError("Invalid Jira issue key")
        if not re.fullmatch(r"[A-Za-z0-9_-]+", stage):
            raise ValueError("Invalid Git stage")
        return f"tasks/{task.jira_issue_key.lower()}-{stage.lower()}"
    from .git_flow import task_stage_branch_name
    return task_stage_branch_name(task.base_task.task_id, stage if stage else None, strategy)


def repo_key(task: SDLCTask, root: Path, stage: str) -> str:
    # Preserve pre-existing worktrees when resuming older Jira tasks.
    if not task.jira_issue_key or not stage or str(root) in task.repos:
        return str(root)
    return f"{root}::{stage}"


async def git_root(path: Path) -> Path | None:
    """Return the repository root containing `path`, or None when it is not inside a Git repository."""
    code, output = await command(["git", "rev-parse", "--show-toplevel"], path)
    return Path(output.strip()).resolve() if code == 0 and output.strip() else None


_workspace_locks: dict[Path, asyncio.Lock] = {}


async def task_workdir(task: SDLCTask, workdir: Path, token: str | None = None, *, stage: str = "", require_git: bool = False) -> Path:
    """Keep the original root as repository identity and isolate files by task."""
    root = await git_root(workdir)
    if root is None:
        if require_git:
            raise RuntimeError(f"Split implementation requires a Git repository at {workdir}")
        return workdir
    key = repo_key(task, root, stage)
    recorded = task.repos.get(key)
    branch = recorded.branch if recorded else task_branch(task, stage=stage)
    git = GitRepo(root, token)
    async with _workspace_locks.setdefault(root, asyncio.Lock()):
        if recorded and not recorded.worktree_path:
            # Existing in-flight tasks may still have uncommitted edits here.
            if await git.out("branch", "--show-current") != branch:
                raise RuntimeError(f"Restore the original task branch {branch} before resuming")
            return workdir
        path = root.parent / f".{root.name}-taskloom" / branch
        if recorded and Path(recorded.worktree_path) != path:
            raise RuntimeError(f"Unexpected task worktree path for {branch}")
        if not recorded:
            info = await create_task_branch(git, task.base_task.task_id, branch)
        if not path.exists():
            if recorded:
                raise RuntimeError(f"Missing task worktree: {path}")
            path.parent.mkdir(parents=True, exist_ok=True)
            await git.run("worktree", "add", str(path), branch, check=True)
        linked = GitRepo(path, token)
        if (await git_root(path) != path or await linked.out("branch", "--show-current") != branch
                or (path / await linked.out("rev-parse", "--git-common-dir")).resolve()
                != (root / await git.out("rev-parse", "--git-common-dir")).resolve()):
            raise RuntimeError(f"Unexpected worktree or branch at {path}")
        target = (path / workdir.relative_to(root)).resolve()
        if not target.is_relative_to(path) or not target.is_dir():
            raise RuntimeError(f"Stage folder missing from task worktree: {target}")
        if not recorded:
            task.repos[key] = TaskRepo(path=str(root), stage=stage if task.jira_issue_key else "", worktree_path=str(path), branch=branch,
                                       base_branch=SANDBOX, base_commit_sha=info.base_sha)
        return target


async def prepare_task_branch(task: SDLCTask, workdir: Path, base_branch: str = SANDBOX,
                              token: str | None = None, auto_stash: bool = False,
                              strategy: str = "multi_repository", stage: str = "") -> TaskRepo | None:
    """Put the repository containing `workdir` on the task's branch, creating it from the latest `sandbox` once.

    `base_branch` is accepted for compatibility and ignored: every task branch starts from `sandbox`, and a
    missing `sandbox` is an error (SandboxMissingError), never a silent fallback to develop/main/HEAD.
    
    In monorepo mode: creates stage branch ({task_id}-{stage}) from integration branch ({task_id}).
    In multi-repository mode: creates task branch ({task_id}) from sandbox.
    
    Raises RuntimeError when the repository has uncommitted changes on another branch, so work from
    different tasks (or from the user) is never mixed into one branch.
    
    Args:
        task: The SDLC task
        workdir: Working directory (must be inside the repository)
        base_branch: Legacy parameter, ignored (always uses sandbox)
        token: GitHub token for fetch operations
        auto_stash: Automatically stash uncommitted changes on other branches
        strategy: "monorepo" or "multi_repository"
        stage: Stage name (required for monorepo mode)
    """
    root = await git_root(workdir)
    if root is None:
        return None
    key = repo_key(task, root, stage)
    recorded = task.repos.get(key)
    
    # Determine branch name based on strategy
    if recorded:
        branch = recorded.branch
    else:
        branch = task_branch(task, strategy, stage)
    
    if auto_stash:
        await stash_leftovers(task, root, branch)
    current, _ = await task_branch_preflight(root, branch, confirmed_dirty_worktree=True)
    repo = GitRepo(root, token)
    
    # Create branch based on strategy
    if strategy == "monorepo" and stage and not task.jira_issue_key:
        from .git_flow import create_stage_branch_from_integration
        info = await create_stage_branch_from_integration(repo, task.base_task.task_id, stage)
    else:
        info = await create_task_branch(repo, task.base_task.task_id, branch)
    
    if info.created:
        task.base_task.logs.append(f"Created `{branch}` from the latest `{SANDBOX}` ({info.base_sha[:10]})")
    if current != branch:
        code, output = await command(["git", "switch", branch], root)
        if code:
            raise RuntimeError(output.strip() or f"Could not switch {root} to {branch}")
    if recorded is None:
        recorded = TaskRepo(path=str(root), stage=stage if task.jira_issue_key else "", branch=branch, base_branch=SANDBOX, base_commit_sha=info.base_sha)
        task.repos[key] = recorded
    return recorded


async def stash_leftovers(task: SDLCTask, root: Path, branch: str) -> None:
    """In a Taskloom-managed clone, set aside uncommitted leftovers (e.g. a lockfile rewritten by `npm install`)
    instead of failing: the task starts from a clean tree and the stash stays recoverable with `git stash list`."""
    code, current = await command(["git", "branch", "--show-current"], root)
    code2, status = await command(["git", "status", "--porcelain"], root)
    if code or code2 or current.strip() == branch or not status.strip():
        return
    code, output = await command(["git", "stash", "push", "--include-untracked", "-m",
                                  f"taskloom: auto-stash before {branch}"], root)
    if code:
        raise RuntimeError("Could not set aside uncommitted changes: " + output.strip())
    task.base_task.logs.append(f"Set aside uncommitted changes on `{current.strip() or 'detached HEAD'}` "
                               f"({len(status.strip().splitlines())} file(s)) with git stash before starting `{branch}`")


async def has_remote(root: Path, name: str) -> bool:
    code, output = await command(["git", "remote"], root)
    return code == 0 and name in output.split()


async def fetch_origin(root: Path, token: str | None) -> None:
    code, output = await command(["git", *auth_args(token), "fetch", "--prune", "origin"], root, 300)
    if code:
        raise RuntimeError("git fetch failed: " + redact_auth(output.strip(), token))


def clean_github_url(repo_url: str) -> str:
    owner, name = parse_github_url(repo_url)
    return f"https://github.com/{owner}/{name}.git"


def safe_repo_name(text: str) -> str:
    """A GitHub-valid repository name made from free text."""
    return re.sub(r"[^A-Za-z0-9._-]+", "-", text).strip("-.") or "repo"


async def commit_with_fallback(path: Path, message: str, allow_empty: bool = False) -> tuple[int, str]:
    """git commit that never needs a human: falls back to a Taskloom identity when git has none."""
    tail = ["commit", "-q", *(["--allow-empty"] if allow_empty else []), "-m", message]
    code, output = await command(["git", *tail], path)
    lowered = output.lower()
    if code and ("identity" in lowered or "tell me who you are" in lowered):
        code, output = await command(["git", "-c", "user.name=Taskloom", "-c", "user.email=taskloom@localhost", *tail], path)
    return code, output


async def heal_local_repository(path: Path, project, stage: str, base: str) -> None:
    """Make a from-scratch repository usable without any manual git step.

    * no commits yet  -> create the initial commit (README when the folder is empty, else everything in it)
    * base branch missing (e.g. `sandbox`) -> create it at the current commit
    """
    code, _ = await command(["git", "rev-parse", "--verify", "--quiet", "HEAD^{commit}"], path)
    if code:  # unborn branch
        if not any(child.name != ".git" for child in path.iterdir()):
            (path / "README.md").write_text(f"# {project.name} — {stage}\n\n{project.description}\n", encoding="utf-8")
        await command(["git", "add", "-A"], path)
        code, output = await commit_with_fallback(path, "Initial commit")
        if code:  # e.g. everything in the folder is git-ignored: still give the base branch a commit
            code, output = await commit_with_fallback(path, "Initial commit", allow_empty=True)
        if code:
            raise RuntimeError("Initial commit failed: " + output.strip())
    for name in dict.fromkeys([base, SANDBOX]):  # a from-scratch repository also gets the fixed task base
        code, _ = await command(["git", "show-ref", "--verify", "--quiet", f"refs/heads/{name}"], path)
        if code:
            code, output = await command(["git", "branch", name], path)
            if code:
                raise RuntimeError(f"Could not create the base branch `{name}`: {output.strip()}")


async def _push_origin(root, ref, token):
    from . import personal_git
    if personal_git.required():
        return await personal_git.push(root, ["origin", ref])
    return await command(["git", *auth_args(token), "push", "origin", ref], root, 300,
                         env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})


async def prepare_existing_repository_branches(path: Path, token: str | None,
                                               default_branch: str = "main") -> list[str]:
    """Give an existing repository the Taskloom branches it lacks, without touching any existing branch.

    `develop` (integration) and `sandbox` (task base) are created from the repository's default branch
    when they are missing locally and on `origin`. Branches that already exist locally or remotely are
    only checked out locally (tracking the remote), never moved, rewritten or force-pushed.
    Returns the names of the branches created locally.
    """
    default = (default_branch or "main").strip() or "main"
    prompt_env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}

    async def local_ref(name: str) -> bool:
        code, _ = await command(["git", "show-ref", "--verify", "--quiet", f"refs/heads/{name}"], path)
        return code == 0

    async def remote_heads() -> set[str]:
        if not await has_remote(path, "origin"):
            return set()
        code, output = await command(["git", *auth_args(token), "ls-remote", "--heads", "origin"], path, 300,
                                     env=prompt_env)
        if code:
            raise RuntimeError("Could not read branches from origin: " + redact_auth(output.strip(), token))
        heads = set()
        for line in output.splitlines():
            parts = line.split("\t", 1)
            if len(parts) == 2 and parts[1].startswith("refs/heads/"):
                heads.add(parts[1][len("refs/heads/"):])
        return heads

    async def base_ref() -> str | None:
        for candidate in (f"refs/heads/{default}", f"refs/remotes/origin/{default}",
                          "refs/heads/main", "refs/heads/master", "HEAD"):
            code, _ = await command(["git", "rev-parse", "--verify", "--quiet", f"{candidate}^{{commit}}"], path)
            if code == 0:
                return candidate
        return None

    origin = await has_remote(path, "origin")
    remote = await remote_heads() if origin else set()
    created: list[str] = []
    for name in (DEVELOP, SANDBOX):
        if await local_ref(name):
            continue
        if name in remote:
            code, output = await command(
                ["git", *auth_args(token), "fetch", "origin", f"refs/heads/{name}:refs/remotes/origin/{name}"],
                path, 300, env=prompt_env,
            )
            if code:
                raise RuntimeError(f"Could not fetch branch `{name}` from origin: "
                                   + redact_auth(output.strip(), token))
            code, output = await command(["git", "branch", "--track", name, f"refs/remotes/origin/{name}"], path)
            if code:
                raise RuntimeError(f"Could not create local branch `{name}`: {output.strip()}")
            created.append(name)
            continue
        base = await base_ref()
        if base is None:
            raise RuntimeError(f"{path} has no commit to create the `{name}` branch from")
        code, output = await command(["git", "branch", name, base], path)
        if code:
            raise RuntimeError(f"Could not create the `{name}` branch: {output.strip()}")
        if origin:
            code, output = await _push_origin(path, f"refs/heads/{name}:refs/heads/{name}", token)
            if code:
                await command(["git", "branch", "-D", name], path)
                raise RuntimeError(f"Could not push the new `{name}` branch to origin: "
                                   + redact_auth(output.strip(), token))
        created.append(name)
    return created


async def ensure_workspace(project, stage: str, token: str | None, persist=None, log=None) -> Path:
    path = Path(project.stage_path(stage)).expanduser().resolve()
    async with _workspace_locks.setdefault(path, asyncio.Lock()):
        return await _ensure_workspace(project, stage, token, persist, log)


async def _ensure_workspace(project, stage: str, token: str | None, persist=None, log=None) -> Path:
    """Make sure the stage's repository exists locally before the stage runs.

    existing: clone `repository.url` into the workspace once (later tasks fetch it).
    create:   fully automatic: init the repo, give it an initial commit and its base branch, pick a name when
              none was set, and create the private GitHub repo when a token is available. The name/URL that
              were decided are written back to the project (`persist`) so the forms show them.
    
    In monorepo mode: sets up the shared repository for all stages.
    In multi-repository mode: sets up the stage-specific repository.
    """
    repository = project.stage_repository(stage)
    path = Path(project.stage_path(stage)).expanduser()
    is_gitlab = repository.provider.value == "gitlab"
    token = (GitLabConnectionToken(token.strip(), repository.gitlab_url) if token else "") if is_gitlab else resolve_token(token)
    is_repo = (path / ".git").exists()
    note = log or (lambda message: None)

    if repository.mode.value == "existing":
        if not repository.url:
            raise RuntimeError(f"Stage {stage} uses an existing repository but its URL is empty")
        if is_gitlab:
            from .gitlab_integration import repository_url
            clean = repository_url(repository.url, repository.gitlab_url)
        else:
            clean = clean_github_url(repository.url)
        if not is_repo:
            if path.exists() and any(path.iterdir()):
                raise RuntimeError(f"{path} is not empty and is not a Git repository; choose an empty folder for the clone")
            path.parent.mkdir(parents=True, exist_ok=True)
            code, output = await command(["git", *auth_args(token, clean), "clone", "--branch", repository.default_branch,
                                          "--", clean, str(path)], path.parent, 1800,
                                         env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
            if code:
                raise RuntimeError("git clone failed: " + redact_auth(output.strip(), token))
        else:
            code, origin = await command(["git", "remote", "get-url", "origin"], path)
            same = (origin.strip().rstrip("/").removesuffix(".git") == clean.removesuffix(".git")) if is_gitlab else (
                not code and parse_github_url(origin.strip()) == parse_github_url(repository.url))
            if code or not same:
                raise RuntimeError(f"{path} is a Git repository whose origin is not {repository.url}")
        created = await prepare_existing_repository_branches(path, token, repository.default_branch)
        if created:
            note("Prepared branch(es) in the existing repository: " + ", ".join(f"`{name}`" for name in created))
        return path

    if repository.mode.value == "create":
        changed = False
        base = repository.default_branch or "main"
        if not repository.default_branch:
            repository.default_branch, changed = base, True
        if not is_repo:
            path.mkdir(parents=True, exist_ok=True)
            code, output = await command(["git", "init", "-q", "-b", base], path)
            if code:
                raise RuntimeError(output.strip() or "git init failed")
        await heal_local_repository(path, project, stage, base)
        if not repository.name.strip():
            repository.name, changed = safe_repo_name(project.stage_repo_name(stage)), True
            note(f"Repository name was empty; using `{repository.name}`")
        if repository.url and not await has_remote(path, "origin"):
            await command(["git", "remote", "add", "origin", clean_github_url(repository.url)], path)
        if not repository.url:
            if token:
                try:
                    repository.url = await create_github_repository(project, stage, token, allow_rename=True)
                    changed = True
                    note(f"Created GitHub repository {repository.url}")
                except GitHubError as exc:
                    note(f"GitHub repository was not created (the work stays local): {exc}")
            else:
                note("No GitHub token: the repository stays local until a token is saved")
        if changed and persist:
            persist(project)
        return path

    if repository.url and (path / ".git").exists() and not await has_remote(path, "origin"):
        await command(["git", "remote", "add", "origin", clean_github_url(repository.url)], path)
    return path


async def describe_new_repository(project, stage: str, token: str | None) -> dict:
    """Validate a token before the project's repository exists: who will own the new repo."""
    token = resolve_token(token)
    if not token:
        raise GitHubError("A GitHub token is required (save one in the project, or set GITHUB_TOKEN)")
    status, user = await github_api("GET", "/user", token)
    if status != 200:
        raise GitHubError("The GitHub token is invalid or expired" if status == 401 else _github_message(status, user))
    return {"status": "valid", "owner": user["login"], "repo": project.stage_repo_name(stage), "will_create": True,
            "private": project.stage_repository(stage).private}


async def create_github_repository(project, stage: str, token: str | None, allow_rename: bool = False) -> str:
    """Create the stage's private repo under the token's account, push the base branch, return its URL.

    With `allow_rename` a name that is already taken gets -2, -3 ... appended; the final name is stored
    in the stage's repository config."""
    from . import personal_git
    token = personal_git.github() if personal_git.required() else resolve_token(token)
    if not token:
        raise GitHubError("A GitHub token is required to create the repository (save one in the project, or set GITHUB_TOKEN)")
    repository = project.stage_repository(stage)
    wanted = safe_repo_name(project.stage_repo_name(stage))
    status, user = await github_api("GET", "/user", token)
    if status != 200:
        raise GitHubError("The GitHub token is invalid or expired" if status == 401 else _github_message(status, user))
    owner = user["login"]
    name, payload = wanted, {}
    for attempt in range(1, 6 if allow_rename else 2):
        name = wanted if attempt == 1 else f"{wanted}-{attempt}"
        status, payload = await github_api("POST", "/user/repos", token, {
            "name": name, "private": repository.private, "auto_init": False,
            "description": f"{project.name} — {stage} (managed by Taskloom SDLC)"[:350],
        })
        if not (status == 422 and "already exists" in json.dumps(payload)):
            break
    if status == 422 and "already exists" in json.dumps(payload):
        raise GitHubError(f"{owner}/{name} already exists on GitHub. Use it as the {stage} stage's existing "
                          "repository, or set a different repository name.")
    if status != 201:
        raise GitHubError(_github_message(status, payload))
    repository.name = name
    url = payload["html_url"]
    root = Path(project.stage_path(stage))
    if await has_remote(root, "origin"):
        await command(["git", "remote", "set-url", "origin", clean_github_url(url)], root)
    else:
        await command(["git", "remote", "add", "origin", clean_github_url(url)], root)
    base = repository.default_branch or "main"
    for name in dict.fromkeys([base, SANDBOX]):
        code, output = await _push_origin(root, f"refs/heads/{name}:refs/heads/{name}", token)
        if code:
            raise GitHubError(f"Created {url}, but pushing `{name}` failed: " + redact_auth(output.strip(), token))
    return url


def redact(text: str, token: str | None) -> str:
    return text.replace(token, "***") if token else text


def parse_github_url(repo_url: str) -> tuple[str, str]:
    match = _GITHUB_URL.match(repo_url.strip())
    if not match:
        raise GitHubError("Repository URL must look like https://github.com/<owner>/<repo>")
    return match.group(1), match.group(2)


def resolve_token(token: str | None) -> str:
    if isinstance(token, (GitHubConnectionToken, GitLabConnectionToken)):
        return token
    return (token or "").strip() or os.environ.get("GITHUB_TOKEN", "").strip()


def push_url(repo_url: str, token: str) -> str:
    """Authenticated HTTPS URL for a single push; non-GitHub URLs (e.g. a local remote) pass through."""
    try:
        owner, repo = parse_github_url(repo_url)
    except GitHubError:
        return repo_url
    if not token:
        raise GitHubError("A GitHub token is required to push (send it, or set GITHUB_TOKEN)")
    return f"https://x-access-token:{token}@github.com/{owner}/{repo}.git"


def _github_request(method: str, path: str, token: str, body: dict | None = None) -> tuple[int, dict | list]:
    request = urllib.request.Request(
        GITHUB_API + path,
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
        headers={
            "Accept": "application/vnd.github+json",
            **({"Authorization": f"Bearer {token}"} if token else {}),
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "taskloom",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as exc:
        try:
            payload = json.loads(exc.read() or b"{}")
        except json.JSONDecodeError:
            payload = {}
        return exc.code, payload
    except urllib.error.URLError as exc:
        raise GitHubError(f"Could not reach GitHub: {exc.reason}") from exc


async def github_api(method: str, path: str, token: str, body: dict | None = None) -> tuple[int, dict | list]:
    return await asyncio.to_thread(_github_request, method, path, token, body)


def _github_message(status: int, payload) -> str:
    message = payload.get("message", "") if isinstance(payload, dict) else ""
    errors = payload.get("errors", []) if isinstance(payload, dict) else []
    details = "; ".join(str(error.get("message", error)) if isinstance(error, dict) else str(error) for error in errors)
    return f"GitHub returned {status}: {message}" + (f" ({details})" if details else "")


async def validate_repository(repo_url: str, token: str | None) -> dict:
    owner, repo = parse_github_url(repo_url)
    token = resolve_token(token)
    if not token:
        raise GitHubError("A GitHub token is required (send it, or set GITHUB_TOKEN)")
    status, payload = await github_api("GET", f"/repos/{owner}/{repo}", token)
    if status == 401:
        raise GitHubError("The GitHub token is invalid or expired")
    if status == 404:
        raise GitHubError(f"{owner}/{repo} was not found, or the token cannot access it")
    if status != 200:
        raise GitHubError(_github_message(status, payload))
    permissions = payload.get("permissions", {}) if isinstance(payload, dict) else {}
    return {
        "status": "valid",
        "owner": owner,
        "repo": repo,
        "default_branch": payload.get("default_branch", ""),
        "can_push": bool(permissions.get("push")),
    }


def commit_message(task: SDLCTask) -> str:
    lines = [f"feat({task.base_task.task_id}): {task.title}"[:120], ""]
    if task.part_index < len(task.parts):
        part = task.parts[task.part_index]
        lines = [f"feat({task.base_task.task_id}): [{task.part_index + 1}/{len(task.parts)}] {part.title}",
                 "", part.description, ""]
    elif task.description:
        lines += [task.description.strip(), ""]
    lines += [f"- {stage}: {result.summary.strip().splitlines()[0][:200]}" for stage, result in task.agent_results.items() if result.summary.strip()]
    lines += ["", "Generated by the Taskloom SDLC pipeline."]
    return "\n".join(lines).strip() + "\n"


async def push_part(task: SDLCTask, project, agent_token) -> None:
    """Retry a local commit after push failure without manufacturing empty commits."""
    part = task.parts[task.part_index]
    for key, repo in task.repos.items():
        if not repo.worktree_path:
            raise GitHubError("Automatic publishing requires an isolated task worktree")
        root = Path(repo.worktree_path)
        git = GitRepo(root)
        previous = next((p.commits[key] for p in reversed(task.parts[:task.part_index])
                         if key in p.commits), repo.base_commit_sha)
        if not await git.out("status", "--porcelain") and await git.rev("HEAD") == part.commits.get(key, previous):
            continue
        token = None
        for stage in project.agents:
            folder = project.stage_path(stage)
            if folder and Path(folder).expanduser().resolve().is_relative_to(repo.path) and (not repo.stage or stage == repo.stage):
                token = agent_token(project.id, stage)
                if token:
                    break
        if not await git.has_origin():
            raise GitHubError(f"No origin configured for {key}")
        repo.pushed = False
        async with _workspace_locks.setdefault(Path(repo.path), asyncio.Lock()):
            repo.commit_sha = await commit_task_work(root, repo.branch, commit_message(task))
        if repo.commit_sha == previous:
            continue
        git.token = token or GitHubConnectionToken(resolve_token(None))
        await git.run("push", "origin", f"HEAD:refs/heads/{repo.branch}", network=True, check=True)
        repo.pushed = True
        part.commits[key] = repo.commit_sha
    if not part.commits:
        raise GitHubError("No Git changes to publish for this part")


async def commit_and_push(task: SDLCTask, repo: TaskRepo, repo_url: str, token: str | None) -> dict:
    """Commit everything on the task branch and push it to `repo_url`."""
    root = Path(repo.worktree_path or repo.path)
    from . import personal_git
    personal = personal_git.required()
    token = personal_git.for_remote(repo_url) if personal else resolve_token(token)
    if isinstance(token, GitHubConnectionToken):
        repo_url = clean_github_url(repo_url)
    assert_not_protected(repo.branch)
    code, current = await command(["git", "branch", "--show-current"], root)
    if code or current.strip() != repo.branch:
        raise GitHubError(f"{root} is on `{current.strip() or 'detached HEAD'}`, not the task branch `{repo.branch}`")

    code, output = await command(["git", "add", "-A"], root)
    if code:
        raise GitHubError(output.strip() or "git add failed")
    code, _ = await command(["git", "diff", "--cached", "--quiet"], root)
    committed = False
    if code:  # something is staged
        code, output = await command(["git", "commit", "-q", "-F", "-"], root, stdin_text=commit_message(task))
        if code:
            raise GitHubError(output.strip() or "git commit failed")
        committed = True
    code, sha = await command(["git", "rev-parse", "HEAD"], root)
    repo.commit_sha = sha.strip()

    ref = f"HEAD:refs/heads/{repo.branch}"
    if personal:
        code, output = await personal_git.push(root, [repo_url, ref], url=repo_url)
    else:
        target = repo_url if isinstance(token, GitHubConnectionToken) else push_url(repo_url, token)
        code, output = await command(["git", *auth_args(token, repo_url), "push", target, ref], root, 300)
    if code:
        raise GitHubError("git push failed: " + redact_auth(output.strip(), token))
    repo.pushed = True
    return {
        "message": "Committed and pushed" if committed else "Nothing new to commit; pushed the branch",
        "commit_sha": repo.commit_sha,
        "branch": repo.branch,
    }


def pull_request_body(task: SDLCTask) -> str:
    parts = [f"## {task.title}", task.description.strip() or "_No description._", "", "## Stages"]
    for stage, result in task.agent_results.items():
        tests = ""
        if result.tests.executed:
            tests = " — tests passed" if result.tests.passed else " — **tests failed**"
        parts.append(f"### {stage} ({result.status}){tests}\n{result.summary.strip()}")
        if result.changes:
            parts.append("Changed: " + ", ".join(f"`{change.file}`" for change in result.changes[:30]))
        if result.issues:
            parts.append("Open issues:\n" + "\n".join(f"- {issue}" for issue in result.issues[:10]))
    if task.revision_count:
        parts.append(f"\nRevisions during the run: {task.revision_count}")
    parts.append(f"\n_Task `{task.base_task.task_id}` — generated by the Taskloom SDLC pipeline; review before merging._")
    return "\n\n".join(parts)


async def create_pull_request(task: SDLCTask, repo: TaskRepo, repo_url: str, token: str | None,
                              title: str | None = None, body: str | None = None) -> dict:
    owner, name = parse_github_url(repo_url)
    token = resolve_token(token)
    if not token:
        raise GitHubError("A GitHub token is required (send it, or set GITHUB_TOKEN)")
    if not repo.pushed:
        raise GitHubError(f"Push `{repo.branch}` before opening a pull request")
    status, payload = await github_api("POST", f"/repos/{owner}/{name}/pulls", token, {
        "title": (title or f"{task.title} ({task.base_task.task_id})")[:250],
        "head": repo.branch,
        "base": DEVELOP,  # never sandbox: sandbox only receives validated releases
        "body": body or pull_request_body(task),
    })
    if status == 422 and "already exists" in json.dumps(payload):
        status, existing = await github_api("GET", f"/repos/{owner}/{name}/pulls?head={owner}:{repo.branch}&state=open", token)
        if status == 200 and isinstance(existing, list) and existing:
            payload, message = existing[0], "A pull request for this branch already exists"
        else:
            raise GitHubError(_github_message(422, payload))
    elif status != 201:
        raise GitHubError(_github_message(status, payload))
    else:
        message = "Pull request created"
    repo.pr_number = payload.get("number")
    repo.pr_url = payload.get("html_url", "")
    return {"message": message, "pr_number": repo.pr_number, "pr_url": repo.pr_url}
