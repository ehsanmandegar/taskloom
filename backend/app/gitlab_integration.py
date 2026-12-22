"""GitLab connection and project discovery. Credentials only live in SecretStore."""
from __future__ import annotations

import asyncio
import json
import re
import urllib.error
import urllib.parse
import urllib.request

CONNECTION_KEY = "gitlab:connection"
DEFAULT_URL = "https://gp.devpod.ir"


class GitLabError(RuntimeError):
    pass


def instance_url(value: str) -> str:
    value = value.strip().rstrip("/")
    try:
        parsed = urllib.parse.urlsplit(value)
        parsed.port
    except ValueError:
        raise GitLabError("آدرس سرور GitLab معتبر نیست.") from None
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.query or parsed.fragment or re.search(r"[\s\\]", value)
            or any(part in {".", ".."} for part in parsed.path.split("/"))):
        raise GitLabError("آدرس GitLab باید یک آدرس HTTPS بدون توکن، نام کاربری یا پارامتر باشد.")
    return value


def repository_url(value: str, base: str) -> str:
    base = instance_url(base)
    value = value.strip().rstrip("/")
    if value.endswith(".git"):
        value = value[:-4]
    prefix = base + "/"
    path = value[len(prefix):] if value.startswith(prefix) else ""
    if (len(path.split("/")) < 2 or not re.fullmatch(r"[A-Za-z0-9_.\-/]+", path)
            or any(part in {"", ".", ".."} for part in path.split("/"))):
        raise GitLabError("آدرس ریپو باید متعلق به همین اتصال GitLab باشد و مسیر گروه/پروژه داشته باشد.")
    return value + ".git"


class GitLabStorageError(GitLabError):
    def __init__(self):
        super().__init__("Secure GitLab token storage is unavailable. Check your user profile and storage permissions.")


def connection(secrets) -> dict:
    try:
        raw = secrets.get(CONNECTION_KEY)
    except OSError as exc:
        raise GitLabStorageError() from exc
    return json.loads(raw) if raw else {}


def status(secrets) -> dict:
    saved = connection(secrets)
    return {"url": saved.get("url", DEFAULT_URL),
            "username": saved.get("username", ""), "token_saved": bool(saved.get("token"))}


def token_for(secrets, base: str) -> str:
    saved = connection(secrets)
    if not saved.get("token") or saved.get("url") != instance_url(base):
        raise GitLabError("ابتدا اتصال و توکن همین سرور GitLab را در تنظیمات پروژه ثبت کنید.")
    return saved["token"]


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never forward PRIVATE-TOKEN to another location.


def _request(base: str, token: str, path: str, method: str = "GET", body: dict | None = None):
    request = urllib.request.Request(
        instance_url(base) + "/api/v4" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"PRIVATE-TOKEN": token, "Accept": "application/json",
                 "Content-Type": "application/json", "User-Agent": "Taskloom"},
    )
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=30) as response:
            return json.loads(response.read()), response.headers.get("X-Next-Page", "")
    except urllib.error.HTTPError as exc:
        messages = {401: "توکن GitLab نامعتبر یا منقضی شده است.",
                    403: "توکن GitLab دسترسی لازم را ندارد.",
                    404: "پروژه یا آدرس API گیت‌لب پیدا نشد.",
                    429: "محدودیت درخواست GitLab؛ کمی بعد دوباره تلاش کنید."}
        raise GitLabError(messages.get(exc.code, f"خطای GitLab (HTTP {exc.code})")) from None
    except (OSError, ValueError):
        raise GitLabError("ارتباط با GitLab برقرار نشد یا پاسخ معتبر نبود؛ آدرس و اتصال شبکه را بررسی کنید.") from None


async def api(base: str, token: str, path: str, method: str = "GET", body: dict | None = None):
    return await asyncio.to_thread(_request, base, token, path, method, body)


async def connect(secrets, url: str, token: str) -> dict:
    base = instance_url(url)
    token = token.strip() or token_for(secrets, base)
    user, _ = await api(base, token, "/user")
    if not isinstance(user, dict) or not user.get("username"):
        raise GitLabError("پاسخ GitLab برای اعتبارسنجی حساب معتبر نیست.")
    try:
        secrets.set(CONNECTION_KEY, json.dumps({"url": base, "token": token, "username": user["username"]}))
    except OSError as exc:
        raise GitLabStorageError() from exc
    return status(secrets)


async def projects(secrets, search: str = "", page: int = 1) -> dict:
    saved = connection(secrets)
    base = saved.get("url", DEFAULT_URL)
    query = urllib.parse.urlencode({"membership": "true", "archived": "false", "simple": "true",
                                   "per_page": 100, "page": page, "search": search,
                                   "order_by": "name", "sort": "asc"})
    rows, next_page = await api(base, token_for(secrets, base), "/projects?" + query)
    if not isinstance(rows, list):
        raise GitLabError("فهرست پروژه‌های GitLab معتبر نیست.")
    return {"url": base, "items": [
        {"id": row["id"], "name": row["name"], "path_with_namespace": row["path_with_namespace"],
         # Some self-hosted instances advertise HTTP clone URLs behind an HTTPS
         # proxy. Build the clone URL from the configured instance and the API's
         # namespace path, keeping credentials on the user's chosen HTTPS host.
         "url": repository_url(base + "/" + row["path_with_namespace"], base),
         "default_branch": row.get("default_branch") or "main"}
        for row in rows if row.get("http_url_to_repo")
    ], "next_page": int(next_page) if next_page else None}


async def branches(secrets, project_id: int, search: str = "", page: int = 1) -> dict:
    saved = connection(secrets)
    base = saved.get("url", DEFAULT_URL)
    query = urllib.parse.urlencode({"per_page": 100, "page": page, "search": search})
    rows, next_page = await api(base, token_for(secrets, base), f"/projects/{project_id}/repository/branches?{query}")
    if not isinstance(rows, list):
        raise GitLabError("فهرست برنچ‌های GitLab معتبر نیست.")
    return {"items": [{"name": row["name"], "default": bool(row.get("default"))} for row in rows],
            "next_page": int(next_page) if next_page else None}


async def validate(base: str, token: str, url: str) -> dict:
    clean = repository_url(url, base)
    path = clean[len(instance_url(base)) + 1:-4]
    row, _ = await api(base, token, "/projects/" + urllib.parse.quote(path, safe=""))
    return {"status": "valid", "owner": path.rsplit("/", 1)[0], "repo": row["name"],
            "default_branch": row.get("default_branch", "")}


async def merge_request(base: str, token: str, url: str, branch: str, target: str, title: str, description: str):
    path = repository_url(url, base)[len(instance_url(base)) + 1:-4]
    endpoint = "/projects/" + urllib.parse.quote(path, safe="") + "/merge_requests"
    query = urllib.parse.urlencode({"state": "opened", "source_branch": branch, "target_branch": target})
    existing, _ = await api(base, token, endpoint + "?" + query)
    row = existing[0] if existing else (await api(base, token, endpoint, "POST", {
        "source_branch": branch, "target_branch": target, "title": title, "description": description,
    }))[0]
    return {"message": "Merge request ready", "pr_number": row["iid"], "pr_url": row["web_url"]}
