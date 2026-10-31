# StrideQuest iteration 3: rightmost-XFF lockout, atomic recap, removed mock premium
import os
import time
import uuid
import threading
import requests
import pytest

BASE_URL = os.environ.get("EXPO_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def register():
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "TestPass123", "name": "TEST_user"})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
    return s


@pytest.fixture(scope="module")
def user():
    s = register()
    yield s
    s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


# --- Lockout: rotating spoofed leftmost XFF must not bypass
class TestLockoutRotatingXFF:
    def test_rotating_spoofed_xff_still_locked(self):
        email = f"test_lock_{uuid.uuid4().hex[:6]}@example.com"
        codes = []
        for n in range(5):
            r = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"},
                              headers={"X-Forwarded-For": f"1.2.3.{n + 1}"})
            codes.append(r.status_code)
        assert codes == [401] * 5, codes
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"},
                          headers={"X-Forwarded-For": "1.2.3.99"})
        assert r.status_code == 429, f"bypassed: {r.status_code} {r.text}"
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"})
        assert r.status_code == 429


# --- Removed mock premium
class TestPremiumRemoved:
    def test_subscription_mock_404(self, user):
        r = user.post(f"{API}/subscription/mock", json={"active": True})
        assert r.status_code == 404, r.text

    def test_game_state_has_no_premium(self, user):
        r = user.get(f"{API}/game/state")
        assert r.status_code == 200
        assert "premium" not in r.json()["player"], r.json()["player"].keys()


# --- Atomic recap under concurrency
class TestRecapConcurrency:
    def test_concurrent_recap(self, user):
        r = user.post(f"{API}/challenges", json={"type_id": "steps_duel", "opponent_id": "p_nova"})
        mid = r.json()["match_id"]
        time.sleep(3.5)
        user.get(f"{API}/challenges/{mid}")
        user.post(f"{API}/activity/demo-steps", json={"amount": 1000}); time.sleep(1.6)
        user.post(f"{API}/activity/demo-steps", json={"amount": 1000}); time.sleep(1.6)
        mv = user.get(f"{API}/challenges/{mid}").json()
        assert mv["status"] == "completed", mv
        results = []

        def call():
            rr = user.post(f"{API}/challenges/{mid}/recap", timeout=90)
            results.append((rr.status_code, rr.json()))

        ts = [threading.Thread(target=call) for _ in range(2)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        print("RESULTS:", results)
        codes = sorted(c for c, _ in results)
        assert codes in ([200, 200], [200, 409]), codes
        oks = [b for c, b in results if c == 200]
        if len(oks) == 2:
            assert sum(1 for b in oks if b["cached"] is False) == 1
            assert oks[0]["recap"] == oks[1]["recap"]
        stored = user.get(f"{API}/challenges/{mid}").json()["recap"]
        assert stored == [b for b in oks if b["cached"] is False][0]["recap"]
        again = user.post(f"{API}/challenges/{mid}/recap").json()
        assert again["cached"] is True and again["recap"] == stored
