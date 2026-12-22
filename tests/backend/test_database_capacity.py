import threading
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from backend.app import db


def test_busy_pool_waits_then_reuses_returned_slot():
    driver = Mock()
    driver.getconn.return_value = SimpleNamespace(closed=False)
    pool = db._BoundedPool(driver, 1)
    started = threading.Event()

    def worker():
        started.set()
        with pool.connection():
            return True

    with ThreadPoolExecutor(1) as executor:
        with pool.connection():
            result = executor.submit(worker)
            assert started.wait(2)
            assert not result.done()
            assert driver.getconn.call_count == 1
        assert result.result(timeout=2)
    assert driver.putconn.call_count == 2


def test_timeout_and_driver_failures_do_not_leak_slots():
    driver = Mock()
    conn = SimpleNamespace(closed=True)
    driver.getconn.side_effect = [OSError(), conn, conn]
    pool = db._BoundedPool(driver, 1, timeout=0.01)
    with pytest.raises(db.StorageError, match="unavailable"):
        with pool.connection():
            pytest.fail()
    with pool.connection():
        with pytest.raises(db.StorageError, match="Timed out"):
            with pool.connection():
                pytest.fail()
    driver.putconn.assert_called_once_with(conn, close=True)
    with pytest.raises(ValueError):
        with pool.connection():
            raise ValueError()
    assert driver.putconn.call_count == 2
