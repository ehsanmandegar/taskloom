"""Loopback-only Responses relay for the local Codex model picker."""
import asyncio
import hmac
import json
import os
from pathlib import Path
import ssl
import tomllib
from contextlib import AsyncExitStack
from functools import lru_cache

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

router = APIRouter()
HOME = Path.home() / ".codex"
OPENAI = "https://chatgpt.com/backend-api/codex/responses"


@lru_cache(maxsize=1)
def _tls():
    return ssl.create_default_context()


def _target(headers, model):
    with (HOME / "config.toml").open("rb") as source:
        providers = tomllib.load(source)["model_providers"]
    secret = providers["taskloom"]["http_headers"]["x-taskloom-key"]
    if not secret or not hmac.compare_digest(secret.encode(), headers.get("x-taskloom-key", "").encode()):
        raise HTTPException(403)
    catalog = json.loads((HOME / "taskloom-models.json").read_bytes())
    route = catalog["taskloom_routes"].get(model)
    if route not in ("openai", "aifa"):
        raise HTTPException(400, "Unknown model")
    if route == "aifa":
        provider = providers["aifa"]
        token = os.environ[provider["env_key"]]
        # Never pass the incoming ChatGPT credentials or session headers to AIFA.
        outgoing = dict(provider.get("http_headers", {}))
        outgoing["Authorization"] = f"Bearer {token}"
        return provider["base_url"].rstrip("/") + "/responses", outgoing
    if not headers.get("authorization", "").startswith("Bearer "):
        raise HTTPException(401)
    allowed = ("authorization", "chatgpt-account-id", "originator", "user-agent",
               "version", "openai-beta", "session_id", "x-codex-turn-metadata")
    return OPENAI, {key: headers[key] for key in allowed if key in headers}


@router.post("/ai/v1/responses", include_in_schema=False)
async def responses(request: Request):
    if (not request.client or request.client.host != "127.0.0.1"
            or request.headers.get("host") != "127.0.0.1:8003"
            or "origin" in request.headers or not request.headers.get("x-taskloom-key")):
        raise HTTPException(403)
    try:
        payload = await request.json()
    except ValueError:
        raise HTTPException(400, "Expected JSON") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("model"), str):
        raise HTTPException(400, "Expected model")
    try:
        url, headers = await asyncio.to_thread(_target, request.headers, payload["model"])
    except (OSError, KeyError, ValueError, TypeError):
        raise HTTPException(503, "Gateway configuration unavailable") from None
    headers.update({"Accept": "text/event-stream", "Content-Type": "application/json"})
    stack = AsyncExitStack()
    try:
        client = await stack.enter_async_context(httpx.AsyncClient(
            verify=await asyncio.to_thread(_tls), trust_env=False, timeout=httpx.Timeout(300, connect=15)))
        upstream = await stack.enter_async_context(client.stream(
            "POST", url, headers=headers, content=await request.body()))
        if upstream.is_redirect:
            raise HTTPException(502, "Provider redirect refused")
    except BaseException as exc:
        await stack.aclose()
        if isinstance(exc, httpx.HTTPError):
            raise HTTPException(502, "Provider unavailable") from None
        raise

    async def stream():
        async with stack:
            async for chunk in upstream.aiter_bytes():
                yield chunk

    return StreamingResponse(stream(), status_code=upstream.status_code,
                             media_type=upstream.headers.get("content-type", "text/event-stream"),
                             background=BackgroundTask(stack.aclose))
