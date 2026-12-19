"""Import local Taskloom JSON state into the scm_tasklom schema.

Reads DATABASE_URL, PGUSER and PGPASSWORD from the repository .env file and feeds
generated SQL to psql, so no database driver is required.
Run: python backend/scripts/import_taskloom_data.py
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = ROOT / ".env"
PSQL = shutil.which("psql") or r"C:\Program Files\PostgreSQL\17\bin\psql.exe"

BUILTIN_STAGES = [
    ("analysis", "\u062a\u062d\u0644\u06cc\u0644", "", True),
    ("backend", "\u0628\u06a9\u200c\u0627\u0646\u062f", "", False),
    ("n8n", "n8n", "", False),
    ("frontend", "\u0641\u0631\u0627\u0646\u062a\u200c\u0627\u0646\u062f", "", False),
    ("qa", "\u06a9\u0646\u062a\u0631\u0644 \u06a9\u06cc\u0641\u06cc\u062a", "", True),
]
SECRET_KEYS = {"github_token", "gitlab_token", "token", "password", "secret", "api_key", "apikey"}


def load_env() -> dict[str, str]:
    values: dict[str, str] = {}
    if not ENV_PATH.exists():
        return values
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        text = line.strip()
        if not text or text.startswith("#") or "=" not in text:
            continue
        key, value = text.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def sql_text(value: object) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def sql_bool(value: object) -> str:
    return "true" if value else "false"


def sql_json(value: object) -> str:
    return sql_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def scrub(value):
    if isinstance(value, dict):
        return {
            key: ("" if key.lower() in SECRET_KEYS and isinstance(item, str) else scrub(item))
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [scrub(item) for item in value]
    return value


def project_rows() -> list[dict]:
    rows: list[dict] = []
    for path in sorted((ROOT / "data" / "projects").glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"skip {path.name}: {exc}", file=sys.stderr)
            continue
        if isinstance(data, dict) and re.fullmatch(r"[a-z0-9][a-z0-9._-]*", str(data.get("id", ""))):
            rows.append(scrub(data))
        else:
            print(f"skip {path.name}: missing or invalid id", file=sys.stderr)
    return rows


def custom_stages() -> list[dict]:
    path = ROOT / "data" / "stages.json"
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"skip stages.json: {exc}", file=sys.stderr)
        return []
    if not isinstance(data, list):
        return []
    return [row for row in data if isinstance(row, dict) and row.get("id") and row.get("name")]


def review_members() -> list[tuple[str, dict]]:
    path = ROOT / "data" / "review-members.json"
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"skip review-members.json: {exc}", file=sys.stderr)
        return []
    if not isinstance(data, dict):
        return []
    return [
        (str(member_id), row)
        for member_id, row in data.items()
        if isinstance(row, dict) and row.get("name") and row.get("digest")
    ]


def stage_statement(stage_id: str, name: str, description: str, report_only: bool, builtin: bool, order: int) -> str:
    return (
        "INSERT INTO stage_catalog (id, name, description, report_only, builtin, sort_order) VALUES ("
        f"{sql_text(stage_id)}, {sql_text(name)}, {sql_text(description)}, "
        f"{sql_bool(report_only)}, {sql_bool(builtin)}, {order}) "
        "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, "
        "report_only = EXCLUDED.report_only, builtin = EXCLUDED.builtin, "
        "sort_order = EXCLUDED.sort_order, updated_at = now();"
    )


def project_statement(row: dict) -> str:
    return (
        "INSERT INTO projects (id, name, description, enabled, sdlc_enabled, repository_strategy, "
        "workflow, agents, monorepo, ai_settings, model_settings, payload) VALUES ("
        f"{sql_text(row['id'])}, {sql_text(row.get('name') or row['id'])}, "
        f"{sql_text(row.get('description') or '')}, {sql_bool(row.get('enabled', True))}, "
        f"{sql_bool(row.get('sdlc_enabled', True))}, "
        f"{sql_text(row.get('repository_strategy') or 'multi_repository')}, "
        f"{sql_json(row.get('workflow') or {})}, {sql_json(row.get('agents') or {})}, "
        f"{sql_json(row.get('monorepo') or {})}, {sql_json(row.get('ai_settings') or {})}, "
        f"{sql_json(row.get('model_settings') or {})}, {sql_json(row)}) "
        "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, "
        "enabled = EXCLUDED.enabled, sdlc_enabled = EXCLUDED.sdlc_enabled, "
        "repository_strategy = EXCLUDED.repository_strategy, workflow = EXCLUDED.workflow, "
        "agents = EXCLUDED.agents, monorepo = EXCLUDED.monorepo, ai_settings = EXCLUDED.ai_settings, "
        "model_settings = EXCLUDED.model_settings, payload = EXCLUDED.payload, updated_at = now();"
    )


def member_statement(member_id: str, row: dict) -> str:
    return (
        "INSERT INTO review_members (id, name, digest) VALUES ("
        f"{sql_text(member_id)}, {sql_text(row['name'])}, {sql_text(row['digest'])}) "
        "ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, digest = EXCLUDED.digest, updated_at = now();"
    )


def build_sql() -> tuple[str, dict[str, int]]:
    statements = [
        "BEGIN;",
        "SET LOCAL search_path TO scm_tasklom;",
        "SET LOCAL client_encoding TO 'UTF8';",
        "INSERT INTO role_knowledge (role, knowledge_path) SELECT name, '' FROM roles ON CONFLICT (role) DO NOTHING;",
    ]
    for order, (stage_id, name, description, report_only) in enumerate(BUILTIN_STAGES):
        statements.append(stage_statement(stage_id, name, description, report_only, True, order))
    for offset, row in enumerate(custom_stages(), start=len(BUILTIN_STAGES)):
        statements.append(
            stage_statement(
                str(row["id"]), str(row["name"]), str(row.get("description") or ""),
                bool(row.get("report_only", True)), False, offset,
            )
        )
    for member_id, row in review_members():
        statements.append(member_statement(member_id, row))
    projects = project_rows()
    for row in projects:
        statements.append(project_statement(row))
    statements.extend([
        "COMMIT;",
        "SELECT 'projects' AS entity, count(*) FROM projects",
        "UNION ALL SELECT 'stage_catalog', count(*) FROM stage_catalog",
        "UNION ALL SELECT 'review_members', count(*) FROM review_members",
        "UNION ALL SELECT 'role_knowledge', count(*) FROM role_knowledge;",
    ])
    return "\n".join(statements), {
        "projects": len(projects),
        "custom_stages": len(custom_stages()),
        "review_members": len(review_members()),
    }


def main() -> int:
    values = load_env()
    database_url = values.get("DATABASE_URL", "").strip()
    if not database_url:
        print("DATABASE_URL is missing in .env", file=sys.stderr)
        return 2
    if not (shutil.which(PSQL) or Path(PSQL).is_file()):
        print("psql executable not found", file=sys.stderr)
        return 2
    sql, counts = build_sql()
    env = os.environ.copy()
    for key in ("PGUSER", "PGPASSWORD"):
        if values.get(key):
            env[key] = values[key]
    env.setdefault("PGCONNECT_TIMEOUT", "10")
    print(json.dumps(counts, ensure_ascii=False))
    result = subprocess.run(
        [PSQL, "-w", database_url, "-v", "ON_ERROR_STOP=1", "-f", "-"],
        input=sql, text=True, encoding="utf-8", env=env,
    )
    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
