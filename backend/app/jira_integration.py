"""Minimal Jira REST client for task creation discovery.

Authenticated users store their own connections. Shared credentials are only
available to the legacy single-user flow.
"""
from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

from .personal_credentials import UserSecrets


CONNECTION_KEY = "jira:connection"


class JiraError(RuntimeError):
    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.status = status


def instance_url(value: str) -> str:
    """Validate and normalize a Jira base URL."""
    value = value.strip().rstrip("/")
    try:
        parsed = urllib.parse.urlsplit(value)
        parsed.port
    except ValueError:
        raise JiraError("Jira URL is not valid.") from None
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or re.search(r"[\s\\]", value)
        or any(part in {".", ".."} for part in parsed.path.split("/"))
    ):
        raise JiraError("Jira URL must be an HTTP(S) address without credentials, query or fragment.")
    return value


AUTH_BASIC = "basic"
AUTH_BEARER = "bearer"
AUTH_COOKIE = "cookie"


def resolve_auth_mode(auth_mode: str, username: str = "", secret: str = "") -> str:
    """Normalize the requested authentication method to 'basic', 'bearer' or 'cookie'."""
    mode = (auth_mode or "auto").strip().lower()
    if mode in {"token", "bearer", "pat"}:
        return AUTH_BEARER
    if mode in {"basic", "password"}:
        return AUTH_BASIC
    if mode in {"cookie", "cookies", "session"}:
        return AUTH_COOKIE
    if mode == "auto":
        return AUTH_BASIC if (username or "").strip() else AUTH_BEARER
    raise JiraError("Jira authentication mode must be 'token', 'basic' or 'cookie'.")


def _cookie_header(secret: str) -> str:
    value = (secret or "").strip()
    if value.lower().startswith("cookie:"):
        value = value[len("cookie:"):].strip()
    if not value:
        raise JiraError("Jira session cookie is required.")
    if re.search(r"[\r\n]", value):
        raise JiraError("Jira session cookie contains invalid characters.")
    pairs = [part.strip() for part in value.split(";") if part.strip()]
    if not pairs or any("=" not in part or part.startswith("=") for part in pairs):
        raise JiraError(
            "Jira session cookie must contain cookie pairs such as "
            "JSESSIONID=...; atlassian.xsrf.token=... ."
        )
    return "; ".join(pairs)


def _auth_header(username: str, secret: str, auth_mode: str = "auto") -> str:
    if not secret.strip():
        raise JiraError("Jira access token or password is required.")
    mode = resolve_auth_mode(auth_mode, username, secret)
    if mode == AUTH_COOKIE:
        raise JiraError("Jira session cookie authentication does not use an Authorization header.")
    if mode == AUTH_BASIC:
        username = username.strip()
        if not username:
            raise JiraError("Jira username is required for basic authentication.")
        encoded = base64.b64encode(f"{username}:{secret}".encode("utf-8")).decode("ascii")
        return f"Basic {encoded}"
    return f"Bearer {secret.strip()}"


def _auth_headers(username: str, secret: str, auth_mode: str = "auto") -> dict[str, str]:
    mode = resolve_auth_mode(auth_mode, username, secret)
    if mode == AUTH_COOKIE:
        return {"Cookie": _cookie_header(secret)}
    return {"Authorization": _auth_header(username, secret, auth_mode)}


def _missing_secret_message(auth_mode: str) -> str:
    if auth_mode == AUTH_BASIC:
        return "Jira password is required for basic authentication."
    if auth_mode == AUTH_COOKIE:
        return "Jira session cookie is required."
    return "Jira access token is required."


def _environment(secrets) -> tuple[str, str, str, str, str]:
    """Personal connections may inherit the server address, never its credentials."""
    if isinstance(secrets, UserSecrets):
        return connection(secrets.store)["url"], "", "", "", ""
    return (
        os.getenv("JIRA_BASE_URL", "").strip().rstrip("/"),
        os.getenv("JIRA_EMAIL", "").strip(),
        os.getenv("JIRA_TOKEN", "").strip(),
        os.getenv("JIRA_USERNAME", "").strip(),
        os.getenv("JIRA_PASSWORD", "").strip(),
    )


def connection(secrets) -> dict:
    """Saved connection, falling back to .env for URL, credentials and auth mode."""
    raw = secrets.get(CONNECTION_KEY) if secrets is not None else None
    try:
        saved = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        saved = {}
    if not isinstance(saved, dict):
        saved = {}
    env_url, env_email, env_token, env_username, env_password = _environment(secrets)
    url = str(saved.get("url") or env_url).strip().rstrip("/")
    username = str(saved.get("username") or saved.get("email") or "").strip()
    mode = str(saved.get("auth_mode") or "").strip().lower()
    if mode in {"token", "bearer", "pat"}:
        mode = AUTH_BEARER
    elif mode in {"basic", "password"}:
        mode = AUTH_BASIC
    elif mode in {"cookie", "cookies", "session"}:
        mode = AUTH_COOKIE
    else:
        mode = ""
    secret = str(saved.get("secret") or saved.get("token") or "")
    if mode != AUTH_BASIC:
        secret = secret.strip()
    if not url or url == env_url:
        if not username:
            username = env_username or env_email
        if not secret and mode != AUTH_COOKIE:
            if mode == AUTH_BASIC:
                if env_password and (not env_username or username == env_username):
                    secret = env_password
                    username = username or env_username
                elif env_token and env_email and username == env_email:
                    secret = env_token
            elif mode == AUTH_BEARER:
                if env_token:
                    secret = env_token
                    username = username or env_email
            elif env_password and (env_username or username):
                secret = env_password
                mode = AUTH_BASIC
                username = username or env_username
            elif env_token:
                secret = env_token
                username = username or env_email
    if not mode:
        mode = resolve_auth_mode("auto", username, secret)
    account = str(saved.get("account") or "").strip()
    return {"url": url, "auth_mode": mode, "username": username, "secret": secret, "account": account}


def _saved_error(secrets) -> str:
    """The last failed Jira authentication for the saved connection, if any."""
    raw = secrets.get(CONNECTION_KEY) if secrets is not None else None
    try:
        saved = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        return ""
    if not isinstance(saved, dict):
        return ""
    return str(saved.get("error") or "").strip()


def status(secrets) -> dict:
    current = connection(secrets)
    has_secret = bool(current["secret"])
    error = _saved_error(secrets) if has_secret else ""
    data = {
        "url": current["url"],
        **({"server_managed": bool(_environment(secrets)[0])} if isinstance(secrets, UserSecrets) else {}),
        "auth_mode": current["auth_mode"],
        "username": current["username"],
        "account": current["account"],
        "connected": has_secret and not error,
        "token_saved": has_secret and current["auth_mode"] == AUTH_BEARER,
        "password_saved": has_secret and current["auth_mode"] == AUTH_BASIC,
        "cookie_saved": has_secret and current["auth_mode"] == AUTH_COOKIE,
    }
    if error:
        data["error"] = error
    return data


def mark_invalid(secrets, message: str) -> None:
    """Remember that the saved credential was rejected so status stops reporting it connected."""
    raw = secrets.get(CONNECTION_KEY) if secrets is not None else None
    try:
        saved = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        saved = {}
    if not isinstance(saved, dict) or not (saved.get("secret") or saved.get("token")):
        return
    saved = {**saved, "error": (message or "").strip()[:300] or "Jira authentication failed."}
    secrets.set(CONNECTION_KEY, json.dumps(saved))


async def verify(secrets) -> dict:
    """Check the saved credential against Jira and report the real connection state."""
    current = connection(secrets)
    if not current["secret"]:
        return status(secrets)
    try:
        account = await connect(current["url"], current["username"], current["secret"], auth_mode=current["auth_mode"])
    except JiraError as exc:
        mark_invalid(secrets, str(exc))
        return status(secrets)
    clear_error(secrets)
    data = status(secrets)
    return {**data, "account": account.get("account") or data.get("account") or ""}


def clear_error(secrets) -> None:
    """Drop a previously recorded rejection after a successful check."""
    raw = secrets.get(CONNECTION_KEY) if secrets is not None else None
    try:
        saved = json.loads(raw) if raw else {}
    except (TypeError, ValueError):
        return
    if isinstance(saved, dict) and saved.get("error"):
        saved = {key: value for key, value in saved.items() if key != "error"}
        secrets.set(CONNECTION_KEY, json.dumps(saved))


def credentials(secrets) -> tuple[str, str, str, str]:
    current = connection(secrets)
    if not current["url"]:
        raise JiraError("Jira URL is not configured.")
    if not current["secret"]:
        raise JiraError(_missing_secret_message(current["auth_mode"]))
    return current["url"], current["username"], current["secret"], current["auth_mode"]


async def save_connection(secrets, url: str, username: str = "", secret: str = "", auth_mode: str = "auto") -> dict:
    """Validate the connection and only then replace the saved credential."""
    base = instance_url(url)
    mode = resolve_auth_mode(auth_mode, username, secret)
    username = (username or "").strip()
    if mode == AUTH_BASIC:
        secret = secret or ""
    elif mode == AUTH_COOKIE:
        secret = _cookie_header(secret) if secret else ""
    else:
        secret = (secret or "").strip()
    env_url, env_email, env_token, env_username, env_password = _environment(secrets)
    if isinstance(secrets, UserSecrets):
        if env_url and base != instance_url(env_url):
            raise JiraError("Use the configured Jira server.")
        if not env_url and not base.startswith("https://"):
            raise JiraError("Use an HTTPS Jira URL.")
    if base == env_url and mode != AUTH_COOKIE:
        if mode == AUTH_BASIC and not username:
            username = env_username or env_email
        if not secret:
            if mode == AUTH_BASIC:
                if env_password and (not env_username or username == env_username):
                    secret = env_password
                elif env_token and env_email and username == env_email:
                    secret = env_token
            elif env_token:
                secret = env_token
    current = connection(secrets)
    if base == current["url"]:
        if mode == AUTH_BASIC and not username and current["auth_mode"] == AUTH_BASIC:
            username = current["username"]
        if (
            not secret
            and current["secret"]
            and current["auth_mode"] == mode
            and (mode in {AUTH_BEARER, AUTH_COOKIE} or current["username"] == username)
        ):
            secret = current["secret"]
    if mode == AUTH_BASIC and not username:
        raise JiraError("Jira username is required for basic authentication.")
    if not secret:
        raise JiraError(_missing_secret_message(mode))
    if isinstance(secrets, UserSecrets) and ("\n" in secret or "\r" in secret):
        raise JiraError("Invalid Jira credential.")
    account = await connect(base, username, secret, auth_mode=mode)
    saved = {"url": base, "auth_mode": mode, "account": account.get("account", "")}
    if mode == AUTH_BASIC:
        saved["username"] = username or account.get("email", "")
    if secret and not (mode != AUTH_COOKIE and base == env_url and secret in {env_token, env_password}):
        saved["secret"] = secret
    secrets.set(CONNECTION_KEY, json.dumps(saved))
    return status(secrets)


def clear_connection(secrets) -> dict:
    secrets.delete(CONNECTION_KEY)
    return status(secrets)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never forward the Jira credential to another location.


def _error_message(exc: urllib.error.HTTPError, auth_mode: str = "") -> str:
    detail = ""
    try:
        payload = json.loads(exc.read().decode("utf-8", errors="ignore") or "{}")
        messages = payload.get("errorMessages") or []
        errors = payload.get("errors") or {}
        parts = [str(item) for item in messages if item]
        parts.extend(f"{key}: {value}" for key, value in errors.items())
        if not parts and payload.get("message"):
            parts.append(str(payload["message"]))
        detail = " | ".join(parts)
    except (OSError, ValueError, TypeError):
        detail = ""
    if exc.code == 429:
        limit = (exc.headers.get("X-RateLimit-Limit") or "").strip() if exc.headers else ""
        if limit == "0":
            base = (
                "Jira is rejecting REST requests for this account because its rate limit is "
                "0 requests/second; ask a Jira administrator to check the rate limiting settings."
            )
        else:
            base = "Jira rate limit reached; try again shortly."
    else:
        unauthorized = {
            AUTH_COOKIE: (
                "Jira session cookie is invalid or expired; sign in again and copy the Cookie header "
                "from a fresh session."
            ),
            AUTH_BASIC: "Jira username or password is invalid or expired.",
            AUTH_BEARER: "Jira access token is invalid or expired.",
        }.get(auth_mode, "Jira token or password is invalid or expired.")
        forbidden = {
            AUTH_COOKIE: "Jira session cookie does not have permission for this operation.",
            AUTH_BASIC: "Jira user does not have permission for this operation.",
            AUTH_BEARER: "Jira token does not have permission for this operation.",
        }.get(auth_mode, "Jira token or password does not have permission for this operation.")
        redirect = (
            "Jira redirected the request to its login page; the session cookie is invalid or expired."
            if auth_mode == AUTH_COOKIE
            else "Jira returned an unexpected redirect; check the Jira URL."
        )
        base = {
            301: redirect,
            302: redirect,
            303: redirect,
            307: redirect,
            401: unauthorized,
            403: forbidden,
            404: "Jira issue or API endpoint was not found.",
        }.get(exc.code, f"Jira request failed (HTTP {exc.code}).")
    return f"{base} {detail}".strip()


def _request(
    base: str,
    username: str,
    secret: str,
    path: str,
    method: str = "GET",
    body: dict | None = None,
    auth_mode: str = "auto",
):
    base = instance_url(base)
    mode = resolve_auth_mode(auth_mode, username, secret)
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "User-Agent": "Taskloom",
    }
    headers.update(_auth_headers(username, secret, mode))
    if mode == AUTH_COOKIE:
        headers["X-Atlassian-Token"] = "no-check"
    request = urllib.request.Request(
        base + path,
        method=method,
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        headers=headers,
    )
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raise JiraError(_error_message(exc, mode), exc.code) from None
    except (OSError, ValueError):
        raise JiraError("Could not reach Jira or its response was not valid JSON.") from None


async def request_json(
    base: str,
    username: str,
    secret: str,
    path: str,
    method: str = "GET",
    body: dict | None = None,
    auth_mode: str = "auto",
):
    return await asyncio.to_thread(_request, base, username, secret, path, method, body, auth_mode)


def _plain_text(value) -> str:
    """Flatten Jira's ADF description objects into readable text."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "\n".join(part for part in (_plain_text(item) for item in value) if part)
    if isinstance(value, dict):
        if value.get("type") == "text":
            return str(value.get("text") or "")
        if value.get("type") == "hardBreak":
            return "\n"
        parts = []
        for key in ("content", "items"):
            if key in value:
                rendered = _plain_text(value[key])
                if rendered:
                    parts.append(rendered)
        if parts:
            return "\n".join(parts) if value.get("type") in {"paragraph", "heading"} else " ".join(parts)
    return ""


def _issue(base: str, row: dict) -> dict:
    fields = row.get("fields") or {}
    project = fields.get("project") or {}
    key = str(row.get("key") or "")
    return {
        "id": str(row.get("id") or ""),
        "key": key,
        "summary": str(fields.get("summary") or ""),
        "description": _plain_text(fields.get("description")),
        "project_key": str(project.get("key") or ""),
        "project_name": str(project.get("name") or ""),
        "status": str((fields.get("status") or {}).get("name") or ""),
        "url": f"{base}/browse/{key}" if key else base,
    }


async def connect(base: str, username: str, secret: str, auth_mode: str = "auto") -> dict:
    user = await request_json(base, username, secret, "/rest/api/2/myself", auth_mode=auth_mode)
    if not isinstance(user, dict) or not (user.get("accountId") or user.get("name") or user.get("displayName")):
        raise JiraError("Jira did not return a valid account.")
    return {
        "account": str(user.get("displayName") or user.get("emailAddress") or user.get("name") or ""),
        "account_id": str(user.get("accountId") or user.get("name") or ""),
        "email": str(user.get("emailAddress") or ""),
    }


async def list_projects(base: str, username: str, secret: str, auth_mode: str = "auto") -> list[dict]:
    rows = await request_json(base, username, secret, "/rest/api/2/project", auth_mode=auth_mode)
    if not isinstance(rows, list):
        raise JiraError("Jira project list is not valid.")
    return [
        {"id": str(row.get("id") or ""), "key": str(row.get("key") or ""), "name": str(row.get("name") or "")}
        for row in rows
        if row.get("key")
    ]


def _issue_type(row) -> dict | None:
    if not isinstance(row, dict) or not row.get("name"):
        return None
    return {"id": str(row.get("id") or ""), "name": str(row.get("name") or ""), "subtask": bool(row.get("subtask"))}


async def list_issue_types(
    base: str,
    username: str,
    secret: str,
    project_key: str,
    auth_mode: str = "auto",
) -> list[dict]:
    key = project_key.strip().upper()
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key):
        raise JiraError("Jira project key is not valid.")
    normalized = instance_url(base)
    path = f"/rest/api/2/issue/createmeta/{urllib.parse.quote(key, safe='')}/issuetypes"
    try:
        payload = await request_json(normalized, username, secret, path, auth_mode=auth_mode)
    except JiraError as exc:
        if exc.status != 404:
            raise
        params = urllib.parse.urlencode({"projectKeys": key, "expand": "projects.issuetypes"})
        payload = await request_json(
            normalized, username, secret, f"/rest/api/2/issue/createmeta?{params}", auth_mode=auth_mode
        )
        projects = payload.get("projects") if isinstance(payload, dict) else None
        project = projects[0] if isinstance(projects, list) and projects else {}
        rows = project.get("issuetypes") if isinstance(project, dict) else None
    else:
        rows = None
        if isinstance(payload, dict):
            rows = payload.get("values")
            if rows is None:
                rows = payload.get("issueTypes")
            if rows is None:
                rows = payload.get("issuetypes")
    if not isinstance(rows, list):
        raise JiraError("Jira issue type list is not valid.")
    types = [item for item in (_issue_type(row) for row in rows) if item]
    return sorted(types, key=lambda item: item["name"].lower())


def _escape_jql_text(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')


def _ascii_digits(value: str) -> str:
    return value.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))


async def search(
    base: str,
    username: str,
    secret: str,
    query: str = "",
    jql: str = "",
    start_at: int = 0,
    max_results: int = 25,
    auth_mode: str = "auto",
) -> dict:
    if not jql.strip():
        text = query.strip()
        key = _ascii_digits(text)
        if not text:
            jql = "created >= -365d ORDER BY updated DESC"
        elif re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*-\d+", key):
            jql = f'key = "{key.upper()}" ORDER BY updated DESC'
        else:
            jql = f'text ~ "{_escape_jql_text(text)}" ORDER BY updated DESC'
    params = urllib.parse.urlencode(
        {
            "jql": jql,
            "startAt": max(0, start_at),
            "maxResults": min(50, max(1, max_results)),
            "fields": "summary,description,status,project",
        }
    )
    payload = await request_json(base, username, secret, f"/rest/api/2/search?{params}", auth_mode=auth_mode)
    rows = payload.get("issues") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        raise JiraError("Jira search response is not valid.")
    return {
        "items": [_issue(instance_url(base), row) for row in rows],
        "total": int(payload.get("total") or len(rows)),
        "start_at": int(payload.get("startAt") or 0),
        "max_results": int(payload.get("maxResults") or len(rows)),
    }


async def get_issue(base: str, username: str, secret: str, key: str, auth_mode: str = "auto") -> dict:
    key = key.strip()
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*-\d+", key):
        raise JiraError("Jira issue key is not valid.")
    normalized = instance_url(base)
    row = await request_json(
        normalized,
        username,
        secret,
        f"/rest/api/2/issue/{urllib.parse.quote(key, safe='')}?fields=summary,description,status,project",
        auth_mode=auth_mode,
    )
    if not isinstance(row, dict):
        raise JiraError("Jira issue response is not valid.")
    return _issue(normalized, row)


async def create_issue(
    base: str,
    username: str,
    secret: str,
    project_key: str,
    summary: str,
    description: str,
    issue_type: str = "Task",
    auth_mode: str = "auto",
) -> dict:
    project_key = project_key.strip().upper()
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", project_key):
        raise JiraError("Jira project key is not valid.")
    normalized = instance_url(base)
    payload = await request_json(
        normalized,
        username,
        secret,
        "/rest/api/2/issue",
        "POST",
        {
            "fields": {
                "project": {"key": project_key},
                "summary": summary.strip(),
                "description": description,
                "issuetype": {"name": (issue_type or "Task").strip()},
            }
        },
        auth_mode=auth_mode,
    )
    key = str(payload.get("key") or "") if isinstance(payload, dict) else ""
    if not key:
        raise JiraError("Jira created an issue but did not return its key.")
    return await get_issue(normalized, username, secret, key, auth_mode=auth_mode)


async def add_comment(secrets, key: str, url: str, text: str) -> None:
    base, username, secret, mode = credentials(secrets)
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*-[0-9]+", key) or url != f"{base}/browse/{key}":
        raise JiraError("The issue does not match your connected Jira server.")
    await request_json(base, username, secret, f"/rest/api/2/issue/{key}/comment",
                       "POST", {"body": text}, auth_mode=mode)


async def update_issue(
    base: str,
    username: str,
    secret: str,
    key: str,
    summary: str,
    description: str,
    auth_mode: str = "auto",
) -> dict:
    key = key.strip()
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*-\d+", key):
        raise JiraError("Jira issue key is not valid.")
    normalized = instance_url(base)
    await request_json(
        normalized,
        username,
        secret,
        f"/rest/api/2/issue/{urllib.parse.quote(key, safe='')}",
        "PUT",
        {"fields": {"summary": summary.strip(), "description": description}},
        auth_mode=auth_mode,
    )
    return await get_issue(normalized, username, secret, key, auth_mode=auth_mode)
