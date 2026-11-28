import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import pytest


def _emulator_host() -> str:
    host = os.getenv("FIREBASE_DATABASE_EMULATOR_HOST", "").strip()
    if not host:
        if os.getenv("FIREBASE_EMULATOR_REQUIRED") == "1":
            pytest.fail("FIREBASE_DATABASE_EMULATOR_HOST is required for emulator tests.")
        pytest.skip("Set FIREBASE_DATABASE_EMULATOR_HOST to run RTDB Emulator tests.")

    parsed = urlsplit(f"http://{host}")
    if parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
        pytest.fail("RTDB security-rule tests may only target a local emulator.")
    return host


def _request_status(request: Request) -> int:
    try:
        with urlopen(request, timeout=5) as response:
            return response.status
    except HTTPError as exc:
        return exc.code


def test_realtime_database_denies_unauthenticated_client_access() -> None:
    host = _emulator_host()
    endpoint = f"http://{host}/securityRuleProbe.json?ns=demo-voxa-platform-default-rtdb"

    read_status = _request_status(Request(endpoint, method="GET"))
    write_status = _request_status(
        Request(
            endpoint,
            data=b'{"shouldNotPersist":true}',
            headers={"Content-Type": "application/json"},
            method="PUT",
        )
    )

    assert read_status in {401, 403}
    assert write_status in {401, 403}
