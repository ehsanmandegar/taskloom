"""Authenticated server-to-browser invalidations. REST remains the source of truth."""
import asyncio
import json
import os
import time
from urllib.parse import urlsplit

from fastapi import WebSocket, WebSocketDisconnect

from . import accounts, live


def visible(change, session):
    topic = change.topic
    user = session["user"]
    teams = {m["team_id"] for m in session["memberships"] if m.get("is_active", True)}
    own = change.owner == user["id"]
    admin = user.get("is_super_admin")
    if topic == "sync":
        return True
    if topic == "access":
        return admin or own or change.team in teams
    if topic in {"preferences", "creation"}:
        return own
    if topic in {"tasks", "output"}:
        return admin or own or change.team in teams
    managed = session["team_admin_projects"]
    if topic in {"log", "runs"}:
        return admin or change.project in managed
    if topic == "releases":
        if admin:
            return True
        try:
            projects = json.loads(change.project)
        except ValueError:
            return False
        return isinstance(projects, list) and bool(projects) and all(
            project in managed or any(
                "release.manage" in row["permissions"] and not row["stage_id"] and
                project in session["team_projects"].get(row["team_id"], []) and
                (not row["project_id"] or row["project_id"] == project)
                for row in session["access"]
            ) for project in projects
        )
    if topic in {"projects", "sdlc", "stage-output"}:
        if admin or change.project in managed or (topic == "projects" and change.team in teams):
            return True
        return any("sdlc.view" in r["permissions"] and
                   change.project in session["team_projects"].get(r["team_id"], []) and
                   (not r["project_id"] or r["project_id"] == change.project) for r in session["access"])
    return False


async def send_changes(socket, sub, token, session):
    last_sent = last_recovery = checked = time.monotonic()
    await socket.send_json({"type": "ready"})
    while True:
        batch = await sub.receive()
        changes = [c for c in batch if visible(c, session)]
        topics = {c.topic for c in changes}
        now = time.monotonic()
        if live.degraded() and now - last_recovery >= 20:
            last_recovery = now
            topics.add("sync")
        if topics.intersection({"sync", "access", "projects"}):
            fresh = await asyncio.to_thread(accounts.session_for_token, token)
            if not fresh:
                await socket.close(code=4401)
                return
            checked = now
            if fresh != session:
                topics.add("access")
            session = fresh
        elif now - checked >= 60:
            # One session lookup, without reloading all team assignments on idle sockets.
            row = await asyncio.to_thread(accounts._session_row, token)
            if not row or not row.get("is_active", True):
                await socket.close(code=4401)
                return
            checked = now
        if topics:
            # No conversation, task, user or team identifiers on the wire.
            projects = sorted({c.project for c in changes if c.topic in {"runs", "log"} and visible(c, session)})
            await socket.send_json({"type": "change", "topics": sorted(topics), "projects": projects})
        elif now - last_sent >= 19:
            await socket.send_json({"type": "heartbeat"})
        else:
            continue
        last_sent = now


async def events(socket: WebSocket):
    origin = socket.headers.get("origin")
    if origin and urlsplit(origin).netloc.lower() != socket.headers.get("host", "").lower():
        allowed = os.getenv("TASKLOOM_LIVE_ORIGINS", "").split(",")
        if origin not in {v.strip() for v in allowed}:
            await socket.close(code=1008)
            return
    await socket.accept()
    try:
        frame = await asyncio.wait_for(socket.receive_json(), timeout=8)
        token = frame.get("token") if isinstance(frame, dict) else None
        with live.subscribe() as sub:
            session = await asyncio.to_thread(accounts.session_for_token, token) if isinstance(token, str) else None
            if not session:
                await socket.close(code=4401)
                return
            sender = asyncio.create_task(send_changes(socket, sub, token, session))
            receiver = asyncio.create_task(socket.receive())
            try:
                done, _ = await asyncio.wait([sender, receiver], return_when=asyncio.FIRST_COMPLETED)
                if sender in done:
                    sender.result()
                elif receiver.result()["type"] != "websocket.disconnect":
                    await socket.close(code=1008)
            finally:
                sender.cancel()
                receiver.cancel()
                await asyncio.gather(sender, receiver, return_exceptions=True)
    except (ValueError, KeyError, asyncio.TimeoutError):
        await socket.close(code=1008)
    except WebSocketDisconnect:
        pass
