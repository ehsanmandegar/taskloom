"""Per-user Windows Credential Manager storage when DPAPI is unavailable."""
import ctypes as c
from ctypes import wintypes as w

_GENERIC = 1
_LOCAL_MACHINE = 2  # Persist for the same user across logins on this machine.
_NOT_FOUND = 1168


class _Credential(c.Structure):
    _fields_ = [
        ("Flags", w.DWORD), ("Type", w.DWORD), ("TargetName", w.LPWSTR),
        ("Comment", w.LPWSTR), ("LastWritten", w.FILETIME),
        ("CredentialBlobSize", w.DWORD), ("CredentialBlob", c.c_void_p),
        ("Persist", w.DWORD), ("AttributeCount", w.DWORD),
        ("Attributes", c.c_void_p), ("TargetAlias", w.LPWSTR), ("UserName", w.LPWSTR),
    ]


_api = c.WinDLL("advapi32", use_last_error=True)
_ptr = c.POINTER(_Credential)
_api.CredWriteW.argtypes = [_ptr, w.DWORD]
_api.CredReadW.argtypes = [w.LPCWSTR, w.DWORD, w.DWORD, c.POINTER(_ptr)]
_api.CredDeleteW.argtypes = [w.LPCWSTR, w.DWORD, w.DWORD]
_api.CredFree.argtypes = [c.c_void_p]
_api.CredFree.restype = None


def write(target: str, data: bytes) -> None:
    buffer = c.create_string_buffer(data)
    credential = _Credential(Type=_GENERIC, TargetName=target, UserName="Taskloom",
                             CredentialBlobSize=len(data), CredentialBlob=c.addressof(buffer),
                             Persist=_LOCAL_MACHINE)
    if not _api.CredWriteW(c.byref(credential), 0):
        raise c.WinError(c.get_last_error())


def read(target: str) -> bytes:
    result = _ptr()
    if not _api.CredReadW(target, _GENERIC, 0, c.byref(result)):
        raise c.WinError(c.get_last_error())
    try:
        return c.string_at(result.contents.CredentialBlob, result.contents.CredentialBlobSize)
    finally:
        _api.CredFree(result)


def delete(target: str) -> None:
    if not _api.CredDeleteW(target, _GENERIC, 0) and c.get_last_error() != _NOT_FOUND:
        raise c.WinError(c.get_last_error())
