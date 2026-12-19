"""Keep the test suite on local file storage.

The shared PostgreSQL database (TASKLOOM_STORAGE=postgres in .env) is for the
running app. Tests must never read or write that data, so storage is pinned to
files before any app module loads .env.
"""
import os

os.environ["TASKLOOM_STORAGE"] = "file"
