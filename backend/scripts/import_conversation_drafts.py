"""Run with python -m backend.scripts.import_conversation_drafts from the project root."""
from pathlib import Path

from backend.app import db
from backend.app.project_creation_models import ProjectConversation
from backend.app.task_discovery import TaskDiscoverySession


def migrate():
    if not db.is_enabled():
        raise RuntimeError("Enable PostgreSQL before importing drafts")
    rows = []
    for kind, folder, model in [
        ("project", "data/conversations", ProjectConversation),
        ("discovery", "data/task-discovery/sessions", TaskDiscoverySession),
    ]:
        for path in Path(folder).glob("*.json"):
            item = model.model_validate_json(path.read_bytes())
            key = item.session_id if kind == "project" else item.id
            if key != path.stem:
                raise ValueError(f"Unexpected draft id in {path.name}")
            payload = item.model_dump(mode="json")
            rows.append((kind, key, item.owner_user_id, payload.get("project_id", ""), db.Json(payload), item.updated_at))
    inserted = 0
    with db._cursor() as cur:
        for statement in db._SCHEMA_STATEMENTS:
            if "conversation_drafts" in statement:
                cur.execute(statement)
        for row in rows:
            cur.execute("""INSERT INTO conversation_drafts(kind,id,owner_id,project_id,payload,updated_at)
                           VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT (kind,id) DO NOTHING""", row)
            inserted += cur.rowcount
    print(f"Imported {inserted} of {len(rows)} drafts. Original files retained.")


if __name__ == "__main__":
    migrate()
