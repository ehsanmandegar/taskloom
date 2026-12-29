import asyncio

from backend.app import live
from backend.app.live_socket import visible


def test_live_socket_reaches_its_own_authentication_without_http_request():
    from fastapi.testclient import TestClient
    from backend.app.main import app

    with TestClient(app).websocket_connect("/api/live") as socket:
        socket.send_json({})
        frame = socket.receive()
        assert frame["type"] == "websocket.close" and frame["code"] == 4401


def test_project_events_require_matching_team_and_permission():
    session = {
        "user": {"id": "member"},
        "memberships": [{"team_id": "one"}],
        "team_projects": {"one": ["project1", "project2"]},
        "team_admin_projects": [],
        "access": [{"team_id": "one", "project_id": "project1", "stage_id": None,
                    "permissions": ["sdlc.view", "release.manage"]}],
    }
    assert visible(live.Change("sdlc", project="project1"), session)
    assert not visible(live.Change("sdlc", project="project2"), session)
    assert not visible(live.Change("log", project="project1"), session)
    assert not visible(live.Change("creation", owner="other"), session)
    assert visible(live.Change("releases", project='["project1"]'), session)
    assert not visible(live.Change("releases", project='["project1", "project2"]'), session)
    assert not visible(live.Change("preferences", owner="other", team="one"), session)


def test_threaded_burst_coalesces_and_overflow_requests_snapshot():
    async def check():
        with live.subscribe() as sub:
            await asyncio.to_thread(lambda: [sub.push(live.Change("tasks")) for _ in range(500)])
            assert await sub.receive(1) == {live.Change("tasks")}
            for i in range(1000):
                sub.push(live.Change("tasks", key=str(i)))
            batch = await sub.receive(1)
            assert live.Change("sync") in batch
            assert len(batch) <= 256
    asyncio.run(check())
