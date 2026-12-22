"""Coalesced invalidations. Only routing metadata crosses PostgreSQL, never task content."""
import asyncio
import json
import logging
import select
import threading
from contextlib import contextmanager, closing
from dataclasses import dataclass, asdict

from . import db

log = logging.getLogger(__name__)
CHANNEL = "taskloom_changes_v1"


@dataclass(frozen=True)
class Change:
    topic: str
    project: str = ""
    team: str = ""
    owner: str = ""
    key: str = ""


class Subscription:
    def __init__(self):
        self.loop = asyncio.get_running_loop()
        self.pending = set()
        self.ready = asyncio.Event()
        self.lock = threading.Lock()

    def push(self, change):
        with self.lock:
            first = not self.pending
            if len(self.pending) >= 256:
                self.pending = {Change("sync")}
            self.pending.add(change)
            if first and not self.loop.is_closed():
                try:
                    self.loop.call_soon_threadsafe(self.ready.set)
                except RuntimeError:
                    if not self.loop.is_closed():
                        raise

    async def receive(self, timeout=20):
        try:
            await asyncio.wait_for(self.ready.wait(), timeout)
        except asyncio.TimeoutError:
            return set()
        await asyncio.sleep(0.15)
        with self.lock:
            self.ready.clear()
            batch, self.pending = self.pending, set()
            return batch


_lock = threading.Lock()
_listeners = set()
_bridge = None
remote_tasks_changed = threading.Event()


@contextmanager
def subscribe():
    sub = Subscription()
    with _lock:
        _listeners.add(sub)
    try:
        yield sub
    finally:
        with _lock:
            _listeners.discard(sub)


def _dispatch(change):
    with _lock:
        for sub in _listeners:
            sub.push(change)


def publish(topic, *, project="", owner="", team="", key=""):
    change = Change(topic, project or "", team or "", owner or "", key or "")
    _dispatch(change)
    bridge = _bridge
    if bridge and topic not in {"output", "stage-output", "log"}:
        bridge.enqueue(change)


def output(state):
    project = getattr(state, "_live_project", "")
    if project:
        publish("stage-output", project=project, key=state.task_id)
    else:
        publish("output", owner=state.owner_user_id, team=state.shared_team_id, key=state.id)


class Bridge(threading.Thread):
    """One dedicated LISTEN connection per process, independent of the REST pool."""
    def __init__(self):
        super().__init__(daemon=True, name="taskloom-live")
        self.done = threading.Event()
        self.lock = threading.Lock()
        self.pending = set()
        self.connected = False

    def enqueue(self, change):
        with self.lock:
            if len(self.pending) >= 512:
                self.pending = {Change("sync")}
            self.pending.add(change)

    def run(self):
        delay = 1
        while not self.done.is_set():
            try:
                with closing(db.psycopg2.connect(db._database_url(), connect_timeout=5,
                                              application_name="taskloom-live")) as conn:
                    conn.autocommit = True
                    with conn.cursor() as cur:
                        cur.execute("LISTEN " + CHANNEL)
                        self.connected = True
                        delay = 1
                        remote_tasks_changed.set()
                        _dispatch(Change("sync"))
                        while not self.done.is_set():
                            if select.select([conn], [], [], 0.3)[0]:
                                conn.poll()
                            with self.lock:
                                batch, self.pending = self.pending, set()
                            if batch:
                                payloads = [json.dumps(asdict(item)) for item in batch]
                                cur.execute("SELECT pg_notify(%s, payload) FROM unnest(%s::text[]) AS payload",
                                            (CHANNEL, [s if len(s) < 7900 else '{"topic":"sync"}' for s in payloads]))
                            while conn.notifies:
                                note = conn.notifies.pop()
                                if note.pid != conn.get_backend_pid():
                                    try:
                                        change = Change(**json.loads(note.payload))
                                        if all(isinstance(v, str) for v in asdict(change).values()):
                                            if change.topic in {"tasks", "sync"}:
                                                remote_tasks_changed.set()
                                            _dispatch(change)
                                    except (ValueError, TypeError):
                                        continue
            except Exception:
                self.connected = False
                self.enqueue(Change("sync"))
                log.warning("Live database channel unavailable. Retrying in %ds", delay)
                self.done.wait(delay)
                delay = min(30, delay * 2)


def start():
    global _bridge
    if db.is_enabled() and _bridge is None:
        _bridge = Bridge()
        _bridge.start()


def degraded():
    return _bridge is not None and not _bridge.connected


def stop():
    global _bridge
    if _bridge:
        _bridge.done.set()
        _bridge.join(timeout=1)
        _bridge = None
