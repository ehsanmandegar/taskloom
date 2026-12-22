"""Small secret store for credentials such as GitHub tokens.

On Windows values use DPAPI or the current user's Windows Credential Manager
when DPAPI protection fails. Elsewhere they are stored in a file readable only by
the owner (mode 0600). Project JSON files never contain the secrets themselves.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import uuid
from pathlib import Path

from .file_lock import FileLock, replace_with_retry

if os.name == "nt":
    import ctypes
    from ctypes import wintypes
    from . import windows_credentials

    class _Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    _crypt32 = ctypes.windll.crypt32
    _kernel32 = ctypes.windll.kernel32
    _CRYPTPROTECT_UI_FORBIDDEN = 0x1
    _ENTROPY = b"taskloom-secret-store"

    def _dpapi(data: bytes, protect: bool) -> bytes:
        data_buffer = ctypes.create_string_buffer(data, len(data))  # kept alive for the call
        entropy_buffer = ctypes.create_string_buffer(_ENTROPY, len(_ENTROPY))
        source = _Blob(len(data), ctypes.cast(data_buffer, ctypes.POINTER(ctypes.c_char)))
        entropy = _Blob(len(_ENTROPY), ctypes.cast(entropy_buffer, ctypes.POINTER(ctypes.c_char)))
        result = _Blob()
        function = _crypt32.CryptProtectData if protect else _crypt32.CryptUnprotectData
        if not function(ctypes.byref(source), None, ctypes.byref(entropy), None, None,
                        _CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(result)):
            raise OSError(f"DPAPI {'encryption' if protect else 'decryption'} failed (Windows error {ctypes.GetLastError()})")
        try:
            return ctypes.string_at(result.pbData, result.cbData)
        finally:
            _kernel32.LocalFree(result.pbData)


class SecretStore:
    def __init__(self, path: Path):
        self.path = Path(path)

    @property
    def scheme(self) -> str:
        return "dpapi" if os.name == "nt" else "file-0600"

    def _read(self) -> dict:
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}

    def _write(self, entries: dict) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temp = self.path.with_name(f"{self.path.name}.{uuid.uuid4().hex}.tmp")
        temp.write_text(json.dumps(entries, indent=2), encoding="utf-8")
        if os.name != "nt":
            os.chmod(temp, 0o600)
        replace_with_retry(temp, self.path)

    def _encode(self, value: str) -> dict:
        raw = value.encode("utf-8")
        if os.name == "nt":
            return {"scheme": "dpapi", "value": base64.b64encode(_dpapi(raw, protect=True)).decode("ascii")}
        return {"scheme": "plain", "value": base64.b64encode(raw).decode("ascii")}

    @staticmethod
    def _decode(entry: dict) -> str:
        raw = base64.b64decode(entry["value"])
        if entry.get("scheme") == "dpapi":
            raw = _dpapi(raw, protect=False)
        return raw.decode("utf-8")

    def has(self, name: str) -> bool:
        return name in self._read()

    def _target(self, name: str) -> str:
        identity = os.path.normcase(str(self.path.resolve())) + "\0" + name
        return "Taskloom:" + hashlib.sha256(identity.encode()).hexdigest()

    def get(self, name: str) -> str | None:
        entry = self._read().get(name)
        if entry and entry.get("scheme") == "wincred":
            if os.name != "nt":
                raise OSError("Windows Credential Manager required")
            return windows_credentials.read(self._target(name)).decode("utf-8")
        return self._decode(entry) if entry else None

    def set(self, name: str, value: str) -> None:
        with FileLock(self.path.with_name(self.path.name + ".lock")):
            entries = self._read()
            if os.name == "nt" and entries.get(name, {}).get("scheme") == "wincred":
                windows_credentials.write(self._target(name), value.encode())
                return
            try:
                entries[name] = self._encode(value)
            except OSError:
                if os.name != "nt":
                    raise
                target = self._target(name)
                windows_credentials.write(target, value.encode())
                entries[name] = {"scheme": "wincred", "value": ""}
                try:
                    self._write(entries)
                except Exception:
                    windows_credentials.delete(target)
                    raise
            else:
                self._write(entries)

    def delete(self, name: str) -> None:
        with FileLock(self.path.with_name(self.path.name + ".lock")):
            entries = self._read()
            entry = entries.pop(name, None)
            if entry is not None:
                if entry.get("scheme") == "wincred":
                    if os.name != "nt":
                        raise OSError("Windows Credential Manager required")
                    windows_credentials.delete(self._target(name))
                self._write(entries)
