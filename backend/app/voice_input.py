"""Short-lived audio uploads for the conversation composer."""
import os

import httpx
from fastapi import HTTPException, Request, Response


ENDPOINT = "https://aifa-chatbot.sandpod.ir/v1/audio/transcriptions"
MAX_BYTES = 10 * 1024 * 1024
FORMATS = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/wav": "wav",
           "audio/mpeg": "mp3"}


def _headers():
    token = os.getenv("AIFA_ASR_TOKEN", "").strip()
    if not token:
        raise HTTPException(503, "voice_auth")
    headers = {"Authorization": f"Bearer {token}"}
    for key, name in (("x-user-id", "AIFA_ASR_USER_ID"), ("Cookie", "AIFA_ASR_COOKIE")):
        value = os.getenv(name, "").strip()
        if value and value.isascii() and value.isprintable():
            headers[key] = value
    return headers


async def _audio_request(endpoint, **kwargs):
    async with httpx.AsyncClient(timeout=60) as client:
        response = await client.post(endpoint, headers=_headers(), **kwargs)
    if response.status_code in (401, 403):
        raise HTTPException(502, "voice_auth")
    if response.status_code == 429:
        raise HTTPException(429, "voice_quota")
    response.raise_for_status()
    return response


async def speak(text: str):
    if not text.strip():
        raise HTTPException(422, "voice_empty")
    try:
        response = await _audio_request(
            ENDPOINT.rsplit("/", 1)[0] + "/speech",
            json={"model": "AIFA-tts", "input": text.strip(), "voice": "alloy"},
        )
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "voice_playback") from exc
    if not response.content.startswith(b"RIFF") or response.content[8:12] != b"WAVE":
        raise HTTPException(502, "voice_playback")
    return Response(response.content, media_type="audio/wav", headers={"Cache-Control": "no-store"})


async def transcribe(request: Request):
    mime = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if mime not in FORMATS:
        raise HTTPException(415, "voice_format")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "voice_size")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(422, "voice_empty")

    try:
        response = await _audio_request(
            ENDPOINT, data={"model": "AIFA-asr-telegram"},
            files={"file": (f"voice.{FORMATS[mime]}", bytes(audio), mime)},
        )
        payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "voice_failed") from exc
    text = payload.get("text") if isinstance(payload, dict) else payload
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(422, "voice_empty")
    return {"text": text.strip()}
