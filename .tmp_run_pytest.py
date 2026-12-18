import itertools
import pathlib
import sys
import tempfile

_counter = itertools.count()

def _mkdtemp(suffix=None, prefix=None, dir=None):
    base = pathlib.Path(dir or tempfile.gettempdir())
    base.mkdir(parents=True, exist_ok=True)
    prefix = prefix or "tmp"
    suffix = suffix or ""
    while True:
        candidate = base / f"{prefix}{next(_counter)}{suffix}"
        try:
            candidate.mkdir()
            return str(candidate)
        except FileExistsError:
            continue

tempfile.mkdtemp = _mkdtemp

_orig_mkdir = pathlib.Path.mkdir

def _mkdir(self, mode=0o777, parents=False, exist_ok=False):
    return _orig_mkdir(self, mode=0o777, parents=parents, exist_ok=exist_ok)

pathlib.Path.mkdir = _mkdir

import _pytest.pathlib as ppl

def make_numbered_dir(root, prefix, mode=0o700):
    root = pathlib.Path(root)
    root.mkdir(parents=True, exist_ok=True)
    for _ in range(10):
        max_existing = max(map(ppl.parse_num, ppl.find_suffixes(root, prefix)), default=-1)
        new_path = root / f"{prefix}{max_existing + 1}"
        try:
            new_path.mkdir()
        except Exception:
            pass
        else:
            ppl._force_symlink(root, prefix + "current", new_path)
            return new_path
    return root

ppl.make_numbered_dir = make_numbered_dir

import pytest
sys.exit(pytest.main(sys.argv[1:]))