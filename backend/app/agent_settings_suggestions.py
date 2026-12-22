"""Inspect a project and propose stage settings with file evidence."""
from __future__ import annotations

import asyncio
import base64
import json
import re
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from urllib.parse import quote, urlencode

from . import gitlab_integration
from .models import GitProvider, RepositoryConfig
from .sdlc_git import GitHubError, github_api, parse_github_url

README_NAMES = ("readme.md", "readme.markdown", "readme.rst", "readme.txt", "readme")
FILE_LIMIT = 128 * 1024
KNOWLEDGE_DIRS = ("knowledge", "docs", "documentation", "guides", "tutorials", "training", "wiki", "آموزش", "مستندات")
CONTAINERS = ("apps", "services", "packages", "components", "src")
STAGE_DIRS = {
    "backend": ("backend", "api", "server", "be", "webapi"),
    "frontend": ("frontend", "web", "client", "ui", "fe", "storefront"),
    "analysis": ("analysis", "analyst"),
    "n8n": ("n8n", "workflows"),
    "qa": ("qa", "tests", "testing"),
}
GUIDE_FILES = ("agents.md", "claude.md", "run_real.md", "setup.md", "installation.md", "getting-started.md",
               "quickstart.md", "development.md", "developer-guide.md", "contributing.md", "architecture.md", "run.md")
PREFERRED_DOCS = ("setup", "getting-started", "run", "development", "training", "tutorials", "guides")
GUIDE_EXTENSIONS = {".md", ".mdx", ".rst", ".adoc", ".txt", ".pdf", ".docx", ".ipynb"}
GUIDE_WORDS = re.compile(r"tutorial|guide|manual|handbook|onboard|learning|training|setup|install|quick.?start|how.?to|runbook|knowledge|first.?steps|آموزش|راهنما", re.I)
CONTENTS_FILES = ("package.json", "pyproject.toml", "makefile", "manage.py", "main.py", "app.py", "__main__.py")
SOURCE_FOLDERS = {"app", "src", "server"}
SUPPORTED_COMPOSE = ("compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml")
SHELL_LANGUAGES = {"", "bash", "sh", "shell", "shell-session", "console", "powershell", "pwsh", "ps1", "cmd", "bat", "zsh"}
INSTALL = re.compile(
    r"(?:(?:npm|pnpm|yarn|bun)\s+(?:install|ci)|yarn$|(?:uv|pipenv)\s+sync|"
    r"(?:python3?\s+-m\s+)?pip3?\s+install|uv\s+pip\s+install|"
    r"(?:poetry|pipenv|bundle|composer)\s+install|dotnet\s+restore)\b", re.I
)
RUN = re.compile(
    r"(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve)|"
    r"(?:uv\s+run\s+|poetry\s+run\s+|python3?\s+-m\s+)?(?:uvicorn|gunicorn|flask\s+run|streamlit\s+run)|"
    r"(?:uv\s+run\s+|poetry\s+run\s+)?python3?\s+(?:[\w./-]+\.py|-m\s+(?!(?:pytest|unittest|pip|venv|build)\b)[\w.]+)|"
    r"dotnet\s+run|go\s+run|cargo\s+run|docker(?:-compose|\s+compose)\s+up|"
    r"node\s+[\w./-]+\.(?:js|mjs)|make\s+(?:run|dev|start|serve))\b", re.I
)
INLINE = re.compile(r"`([^`\n]+)`")
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
FENCE = re.compile(r"^`{3,}|^~{3,}")
PROMPT_HEADING = re.compile(r"^(?:system prompt|agent (?:prompt|instructions)|پرامپت(?: سیستم| عامل)?|دستورالعمل عامل)$", re.I)
OTHER_ENVIRONMENT = re.compile(r"\b(?:production|deploy(?:ment)?|build|tests?|testing|lint|preview)\b|استقرار|تست|آزمون", re.I)
STAGE_FOLDER = re.compile(r"(?<![\w-])(frontend|backend|analysis|n8n|qa)(?![\w-])", re.I)


class SuggestionError(ValueError):
    pass


@dataclass
class Directory:
    files: tuple[str, ...] = ()
    dirs: tuple[str, ...] = ()

    def find(self, names: tuple[str, ...], *, directories: bool = False) -> list[str]:
        entries = {name.casefold(): name for name in (self.dirs if directories else self.files)}
        return [entries[name] for name in names if name in entries]


@dataclass
class ProjectFiles:
    component: str = ""
    directories: dict[str, Directory] = field(default_factory=dict)
    contents: dict[str, str] = field(default_factory=dict)
    knowledge: str | None = None
    references: list[str] = field(default_factory=list)


def relative(folder: str, name: str) -> str:
    return f"{folder}/{name}" if folder else name


def rank_guides(directory: Directory) -> list[str]:
    named = directory.find(GUIDE_FILES + README_NAMES)
    other = sorted(name for name in directory.files
                   if PurePosixPath(name).suffix.lower() in GUIDE_EXTENSIONS and GUIDE_WORDS.search(name))
    return list(dict.fromkeys(named + other))


async def inspect_project(stage, list_directory, read_file) -> ProjectFiles:
    project = ProjectFiles()
    root = project.directories[""] = await list_directory("")
    stage_names = STAGE_DIRS.get(stage, (stage.casefold(),))
    direct = root.find(stage_names, directories=True)
    if direct:
        project.component = direct[0]
    else:
        containers = root.find(CONTAINERS, directories=True)
        for parent, listing in zip(containers, await asyncio.gather(*(list_directory(path) for path in containers))):
            if matches := listing.find(stage_names, directories=True):
                project.component = relative(parent, matches[0])
                break
    if project.component:
        project.directories[project.component] = await list_directory(project.component)

    scopes = list(reversed(project.directories))
    knowledge_dirs = [
        relative(scope, name)
        for scope in scopes
        for name in project.directories[scope].find(KNOWLEDGE_DIRS, directories=True)
    ]
    doc_dirs = knowledge_dirs[:4]
    doc_listings = await asyncio.gather(*(list_directory(path) for path in doc_dirs))
    project.directories.update(zip(doc_dirs, doc_listings))
    nested_docs = []
    for directory, listing in zip(doc_dirs, doc_listings):
        children = listing.find(stage_names + PREFERRED_DOCS, directories=True)
        nested_docs.extend(relative(directory, name) for name in children[:2])
    nested_docs = nested_docs[:4]
    nested_listings = await asyncio.gather(*(list_directory(path) for path in nested_docs))
    project.directories.update(zip(nested_docs, nested_listings))
    doc_dirs = [*nested_docs, *doc_dirs]

    file_paths: list[str] = []
    for scope in [*scopes, *doc_dirs]:
        listing = project.directories.get(scope, Directory())
        guides = rank_guides(listing)
        if scope in doc_dirs and not guides:
            guides = sorted(name for name in listing.files if PurePosixPath(name).suffix.lower() in GUIDE_EXTENSIONS)
        files = [relative(scope, name) for name in guides[:6]]
        project.references.extend(files)
        if project.knowledge is None and files and scope in doc_dirs:
            project.knowledge = scope
        config = listing.find(CONTENTS_FILES) if scope in scopes else []
        projects = [name for name in listing.files if name.lower().endswith(".csproj")]
        if scope in scopes and len(projects) == 1:
            config.extend(projects)
        file_paths.extend(relative(scope, name) for name in config)
        file_paths.extend(path for path in files if PurePosixPath(path).suffix.lower() not in {".pdf", ".docx", ".ipynb"})
        if scope in scopes:
            code_dirs = [name for name in listing.dirs if name.casefold() in SOURCE_FOLDERS]
            for name in code_dirs[:2]:
                path = relative(scope, name)
                if path in project.directories:
                    continue
                code = project.directories[path] = await list_directory(path)
                file_paths.extend(relative(path, file) for file in code.find(("main.py", "app.py", "__main__.py")))
    if project.knowledge is None:
        project.knowledge = next((path for path in doc_dirs if project.directories.get(path, Directory()).dirs), None)
    if project.knowledge is None and project.references:
        parent = str(PurePosixPath(project.references[0]).parent)
        project.knowledge = "" if parent == "." else parent

    files = list(dict.fromkeys(file_paths))[:24]
    for offset in range(0, len(files), 6):
        batch = files[offset:offset + 6]
        project.contents.update(zip(batch, await asyncio.gather(*(read_file(path) for path in batch))))
    return project


async def local_source(folder: Path, stage: str) -> ProjectFiles:
    def list_local(path: str) -> Directory:
        parent = folder / path
        entries = [item for item in parent.iterdir() if not item.is_symlink() and item.resolve().parent == parent]
        return Directory(tuple(item.name for item in entries if item.is_file()),
                         tuple(item.name for item in entries if item.is_dir()))

    def read_local(path: str) -> str:
        target = folder / path
        if not target.is_file() or not target.resolve().is_relative_to(folder):
            return ""
        with target.open("rb") as stream:
            return stream.read(FILE_LIMIT).decode("utf-8-sig", errors="replace")

    async def list_directory(path: str) -> Directory:
        return await asyncio.to_thread(list_local, path)

    async def read_file(path: str) -> str:
        return await asyncio.to_thread(read_local, path)

    return await inspect_project(stage, list_directory, read_file)


async def remote_source(repo: RepositoryConfig, token: str, stage: str) -> ProjectFiles:
    ref = urlencode({"ref": repo.default_branch})
    if repo.provider == GitProvider.gitlab:
        url = gitlab_integration.repository_url(repo.url, repo.gitlab_url)
        namespace = quote(url[len(repo.gitlab_url) + 1:-4], safe="")
        endpoint = f"/projects/{repo.gitlab_project_id or namespace}/repository"

        async def list_directory(path: str) -> Directory:
            query = f"{ref}&per_page=100"
            if path:
                query += "&" + urlencode({"path": path})
            entries = []
            page = "1"
            for _ in range(10 if not path else 2):
                rows, page = await gitlab_integration.api(
                    repo.gitlab_url, token, f"{endpoint}/tree?{query}&page={page}"
                )
                if not isinstance(rows, list):
                    raise SuggestionError("فهرست فایل‌های ریپو معتبر نیست.")
                entries.extend(rows)
                if not page or not page.isdecimal():
                    break
            return Directory(tuple(row["name"] for row in entries if row["type"] == "blob" and row.get("mode") != "120000"),
                             tuple(row["name"] for row in entries if row["type"] == "tree"))

        async def read_file(path: str) -> str:
            data, _ = await gitlab_integration.api(
                repo.gitlab_url, token, f"{endpoint}/files/{quote(path, safe='')}?{ref}"
            )
            return decode_content(data)
    else:
        owner, repository = parse_github_url(repo.url)
        endpoint = f"/repos/{quote(owner, safe='')}/{quote(repository, safe='')}/contents"

        async def list_directory(path: str) -> Directory:
            suffix = "/" + quote(path) if path else ""
            status, entries = await github_api("GET", f"{endpoint}{suffix}?{ref}", token)
            if status != 200 or not isinstance(entries, list):
                raise GitHubError(f"خواندن شاخهٔ انتخاب‌شده در GitHub ناموفق بود (HTTP {status}).")
            return Directory(tuple(row["name"] for row in entries if row["type"] == "file"),
                             tuple(row["name"] for row in entries if row["type"] == "dir"))

        async def read_file(path: str) -> str:
            status, data = await github_api("GET", f"{endpoint}/{quote(path)}?{ref}", token)
            if status != 200:
                raise GitHubError(f"خواندن فایل‌های GitHub ناموفق بود (HTTP {status}).")
            return decode_content(data)

    return await inspect_project(stage, list_directory, read_file)


def decode_content(data: dict) -> str:
    if not isinstance(data, dict) or data.get("encoding") != "base64" or not data.get("content"):
        return ""
    encoded_limit = FILE_LIMIT * 4 // 3 + 4096
    encoded = "".join(data["content"][:encoded_limit].split())
    encoded = encoded[:len(encoded) - len(encoded) % 4]
    return base64.b64decode(encoded)[:FILE_LIMIT].decode("utf-8-sig", errors="replace")


def readme_settings(readme: str, stage: str) -> tuple[dict[str, str], str]:
    commands: dict[str, tuple[int, str]] = {}
    headings: list[tuple[int, str]] = []
    prompt_lines = []
    title = ""
    fence = None
    shell = False
    working_directory = ""
    for raw in re.sub(r"<!--.*?-->", "", readme, flags=re.S).splitlines():
        line = raw.strip()
        if marker := FENCE.match(line):
            if fence is None:
                fence = marker[0]
                shell = line[marker.end():].strip().lower() in SHELL_LANGUAGES
                working_directory = ""
            elif marker[0].startswith(fence) and not line[marker.end():].strip():
                fence = None
            continue
        if fence is None and (heading := HEADING.match(line)):
            depth, label = len(heading[1]), heading[2]
            if depth == 1 and not title:
                title = label
            headings = [item for item in headings if item[0] < depth]
            headings.append((depth, label))
            continue
        context = " ".join(label for depth, label in headings if depth > 1)
        context_stages = {match.lower() for match in STAGE_FOLDER.findall(context)}
        if context_stages and stage not in context_stages:
            continue
        if any(PROMPT_HEADING.fullmatch(label) for _, label in headings):
            prompt_lines.append(raw)
            continue
        if OTHER_ENVIRONMENT.search(context):
            continue
        if fence is not None and not shell:
            continue
        candidates = [line.removeprefix("$ ").removeprefix("> ")] if fence else INLINE.findall(line)
        for candidate in candidates:
            if fence and re.fullmatch(r"cd (?:\./)?[\w./-]+", candidate):
                directory = candidate[3:].removeprefix("./")
                working_directory = candidate if directory and all(part not in {"", ".."} for part in directory.split("/")) else None
                continue
            # Select standalone command lines. Preserve an explicit relative cd in the same block.
            if working_directory is None or not candidate or re.search(r"[;&|`<>$]", candidate) or len(candidate) > 500:
                continue
            named_stages = context_stages | {match.lower() for match in STAGE_FOLDER.findall(working_directory)}
            if named_stages and stage not in named_stages:
                continue
            field = "setup_command" if INSTALL.match(candidate) else "run_command" if RUN.match(candidate) else ""
            if field:
                score = 2 * bool(named_stages) + bool(fence)
                command = f"{working_directory} && {candidate}" if working_directory else candidate
                if field not in commands or score > commands[field][0]:
                    commands[field] = score, command
    values = {field: command for field, (_, command) in commands.items()}
    if prompt := "\n".join(prompt_lines).strip()[:4000]:
        values["system_prompt"] = prompt
    return values, title[:160]



def package_metadata(text: str) -> dict:
    try:
        data = json.loads(text)
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def python_metadata(text: str) -> dict:
    try:
        import tomllib

        return tomllib.loads(text)
    except (ImportError, ValueError):
        return {}


def prefixed_command(command: str, folder: str) -> str:
    if not folder:
        return command
    # A path discovered from the repository also becomes part of the shell command.
    if not re.fullmatch(r"[\w./ -]+", folder):
        return ""
    return f'cd "{folder}" && {command}'


def manifest_commands(project: ProjectFiles, scope: str):
    listing = project.directories[scope]
    files = {name.casefold(): name for name in listing.files}

    if package := files.get("package.json"):
        package_path = relative(scope, package)
        data = package_metadata(project.contents.get(package_path, ""))
        declared = str(data.get("packageManager", "")).split("@", 1)[0]
        managers = {"pnpm-lock.yaml": "pnpm", "yarn.lock": "yarn", "bun.lock": "bun",
                    "bun.lockb": "bun", "package-lock.json": "npm", "npm-shrinkwrap.json": "npm"}
        root = project.directories[""]
        root_package = package_metadata(project.contents.get("package.json", ""))
        workspace = bool(scope and (root.find(("pnpm-workspace.yaml",)) or root_package.get("workspaces")))
        root_manager_files = root.find(tuple(managers)) if workspace else []
        local_manager_files = listing.find(tuple(managers))
        lockfiles = local_manager_files or root_manager_files
        lockfile = next((name for name in lockfiles if not declared or managers[name.casefold()] == declared), "")
        manager = declared or (managers[lockfile.casefold()] if lockfile else "npm")
        if manager in {"npm", "pnpm", "yarn", "bun"}:
            install = "npm ci" if manager == "npm" and lockfile else f"{manager} install"
            install_scope = "" if workspace and not local_manager_files else scope
            if data:
                evidence = [package_path]
                if lockfile:
                    evidence.append(relative(install_scope, lockfile))
                yield "setup_command", prefixed_command(install, install_scope), evidence
            scripts = data.get("scripts")
            if isinstance(scripts, dict):
                script = next((key for key in ("dev", "start", "serve") if isinstance(scripts.get(key), str) and scripts[key].strip()), "")
                if script:
                    yield "run_command", prefixed_command(f"{manager} run {script}", scope), [package_path]

    pyproject = relative(scope, files.get("pyproject.toml", "pyproject.toml"))
    metadata = python_metadata(project.contents.get(pyproject, ""))
    python_runner = ""
    if lockfile := next((name for name in ("uv.lock", "poetry.lock", "pipfile.lock") if name in files), ""):
        manager, install = {
            "uv.lock": ("uv run ", "uv sync"),
            "poetry.lock": ("poetry run ", "poetry install"),
            "pipfile.lock": ("pipenv run ", "pipenv sync"),
        }[lockfile]
        python_runner = manager
        yield "setup_command", prefixed_command(install, scope), [relative(scope, files[lockfile])]
    elif requirements := files.get("requirements.txt"):
        if re.fullmatch(r"[\w.-]+", requirements):
            yield "setup_command", prefixed_command(f"python -m pip install -r {requirements}", scope), [relative(scope, requirements)]
    elif "pyproject.toml" in files and (metadata.get("build-system") or metadata.get("project")):
        yield "setup_command", prefixed_command("python -m pip install -e .", scope), [pyproject]

    python_project = metadata.get("project")
    scripts = python_project.get("scripts") if isinstance(python_project, dict) else None
    if isinstance(scripts, dict):
        script = next((key for key in ("dev", "start", "serve", "run") if key in scripts), "")
        if script:
            yield "run_command", prefixed_command(python_runner + script, scope), [pyproject]

    for path, content in project.contents.items():
        relative_path = path.removeprefix(scope + "/") if scope else path
        if scope and relative_path == path:
            continue
        parts = PurePosixPath(relative_path).parts
        if len(parts) > 2 or (len(parts) == 2 and parts[0].casefold() not in SOURCE_FOLDERS):
            continue
        filename = parts[-1]
        if filename == "manage.py" and "execute_from_command_line" in content:
            yield "run_command", prefixed_command(f"{python_runner}python manage.py runserver", scope), [path]
        elif filename in {"app.py", "main.py", "__main__.py"}:
            application = re.search(r"^([a-zA-Z_]\w*)(?:\s*:[^=\n]+)?\s*=\s*FastAPI\(", content, re.M)
            module = ".".join((*parts[:-1], PurePosixPath(filename).stem))
            if application and "fastapi" in content and all(part.isidentifier() for part in module.split(".")):
                yield "run_command", prefixed_command(f"{python_runner}python -m uvicorn {module}:{application[1]} --reload", scope), [path]
            elif len(parts) == 1 and re.search(r'^if __name__\s*==\s*["\x27]__main__["\x27]', content, re.M):
                yield "run_command", prefixed_command(f"{python_runner}python {filename}", scope), [path]

    if makefile := files.get("makefile"):
        path = relative(scope, makefile)
        targets = set(re.findall(r"^([a-z][a-z-]+):(?!=)", project.contents.get(path, ""), re.M))
        for field, names in (("setup_command", ("install", "setup")), ("run_command", ("dev", "start", "serve", "run"))):
            if target := next((name for name in names if name in targets), ""):
                yield field, prefixed_command(f"make {target}", scope), [path]

    dotnet_projects = [name for name in listing.files if name.lower().endswith(".csproj")]
    if len(dotnet_projects) == 1:
        name = dotnet_projects[0]
        path = relative(scope, name)
        if re.fullmatch(r"[\w.-]+\.csproj", name, re.I) and "Microsoft.NET.Sdk.Web" in project.contents.get(path, ""):
            yield "setup_command", prefixed_command(f"dotnet restore {name}", scope), [path]
            yield "run_command", prefixed_command(f"dotnet run --project {name}", scope), [path]

    if compose := next((files[name] for name in SUPPORTED_COMPOSE if name in files), ""):
        if re.fullmatch(r"[\w.-]+", compose):
            yield "run_command", prefixed_command(f"docker compose -f {compose} up", scope), [relative(scope, compose)]


def suggest(folder: Path, source: ProjectFiles, stage: str, label: str, project: str) -> dict:
    values = {"project_path": str(folder)}
    evidence = {"project_path": [".", source.component] if source.component else ["."]}

    def add(field: str, value: str, files: list[str]) -> None:
        if value and field not in values:
            values[field] = value
            evidence[field] = files

    if source.knowledge is not None:
        files = [path for path in source.references if str(PurePosixPath(path).parent) == (source.knowledge or ".")]
        add("knowledge_path", str(folder / source.knowledge), [source.knowledge or ".", *files[:3]])

    title = ""
    scopes = [source.component, ""] if source.component else [""]
    for scope in scopes:
        for path in source.references:
            parent = str(PurePosixPath(path).parent)
            belongs = parent == "." or parent.split("/")[0].casefold() in KNOWLEDGE_DIRS
            if scope:
                belongs = parent == scope or parent.startswith(scope + "/")
            if not belongs or path not in source.contents:
                continue
            settings, heading = readme_settings(source.contents[path], stage)
            if PurePosixPath(path).name.casefold() in README_NAMES and heading and not title:
                title = heading
            for field, command in settings.items():
                if field == "system_prompt":
                    add(field, command, [path])
                else:
                    if source.component and not scope and not command.startswith(f"cd {source.component} && "):
                        continue
                    # Root guides under docs are written for the root; guides beside a component use that component.
                    add(field, prefixed_command(command, scope), [path])
        if scope or not source.component:
            for field, command, files in manifest_commands(source, scope):
                add(field, command, files)

    references = sorted(source.references, key=lambda path: PurePosixPath(path).name.casefold() not in {"agents.md", "claude.md"})[:4]
    command_sources = [path for field in ("setup_command", "run_command") for path in evidence.get(field, ())]
    prompt_sources = list(dict.fromkeys([*references, *command_sources]))
    if prompt_sources or source.component:
        lines = [f"You are responsible for the {label} stage of {title or project}."]
        if source.component:
            lines.append(f"Focus on the `{source.component}/` component.")
        if references:
            listed = ", ".join(f"`{path}`" for path in references)
            lines.append(f"Read {listed} for project conventions and operating instructions relevant to this task.")
        if command_sources:
            listed = ", ".join(f"`{path}`" for path in dict.fromkeys(command_sources))
            lines.append(f"Use {listed} to verify how dependencies are installed and how the project is started.")
        add("system_prompt", "\n".join(lines), prompt_sources or [source.component])
    return {"values": values, "evidence": evidence}
