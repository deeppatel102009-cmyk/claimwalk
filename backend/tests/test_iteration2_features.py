# StrideQuest iteration 2: finish-race fix, anti-farming practice matches, email+IP lockout, AI match recap
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def register():
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "TestPass123", "name": "TEST_user"})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
    return s, email


def add_steps(s, amount=1000):
    r = s.post(f"{API}/activity/demo-steps", json={"amount": amount})
    time.sleep(1.6)
    return r


def new_match(s):
    r = s.post(f"{API}/challenges", json={"type_id": "steps_duel", "opponent_id": "p_nova"})
    assert r.status_code == 200, r.text
    return r.json()["match_id"]


@pytest.fixture(scope="module")
def user():
    s, _ = register()
    yield s
    s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


@pytest.fixture(scope="module")
def won_match(user):
    """A real win (used by reward + recap tests)."""
    mid = new_match(user)
    time.sleep(3.5)
    user.get(f"{API}/challenges/{mid}")
    add_steps(user, 1000)
    add_steps(user, 1000)
    mv = user.get(f"{API}/challenges/{mid}").json()
    assert mv["status"] == "completed" and mv["outcome"] == "win", mv
    return mv


# --- Bug fix: finish right after pending delay without GET
class TestFinishRace:
    def test_finish_without_prior_get(self, user):
        mid = new_match(user)
        assert user.post(f"{API}/challenges/{mid}/finish").status_code == 400  # still pending
        time.sleep(3.5)
        r = user.post(f"{API}/challenges/{mid}/finish")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "completed" and d["outcome"] in ("win", "loss", "tie")


# --- Anti-farming
class TestAntiFarming:
    def test_idle_losses_are_practice_and_win_still_rewarded(self):
        s, _ = register()
        try:
            for i in range(5):  # 5 idle losses would exhaust the daily slots if counted
                mid = new_match(s)
                time.sleep(3.3)
                d = s.post(f"{API}/challenges/{mid}/finish").json()
                assert d["outcome"] == "loss", d
                assert d["my_score"] < 1500 * 0.25
                assert d["practice"] is True and d["rewards"] == {"coins": 0, "xp": 0}, d
            mid = new_match(s)
            time.sleep(3.5)
            s.get(f"{API}/challenges/{mid}")
            add_steps(s, 1000)
            add_steps(s, 1000)
            mv = s.get(f"{API}/challenges/{mid}").json()
            assert mv["outcome"] == "win" and mv["practice"] is False, mv
            assert mv["rewards"] == {"coins": 150, "xp": 200}, mv["rewards"]
            c = s.post(f"{API}/challenges/{mid}/claim").json()
            assert c["coins"] == 150 and c["xp"] == 200
        finally:
            s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


# --- Lockout keyed by email+IP
class TestLockout:
    def test_lockout_per_email(self):
        email = f"test_lock_{uuid.uuid4().hex[:6]}@example.com"
        for _ in range(5):
            assert requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"}).status_code == 401
        assert requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"}).status_code == 429
        other = f"test_lock_{uuid.uuid4().hex[:6]}@example.com"
        assert requests.post(f"{API}/auth/login", json={"email": other, "password": "wrongpass1"}).status_code == 401

    def test_lockout_not_bypassable_with_spoofed_xff(self):
        email = f"test_lock_{uuid.uuid4().hex[:6]}@example.com"
        for _ in range(5):
            requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"})
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass1"},
                          headers={"X-Forwarded-For": f"10.9.{uuid.uuid4().int % 250}.7"})
        assert r.status_code == 429, f"lockout bypassed via spoofed X-Forwarded-For: {r.status_code}"


# --- AI recap
class TestRecap:
    def test_recap_requires_auth(self):
        assert requests.post(f"{API}/challenges/m_x/recap").status_code == 401

    def test_recap_unknown_404(self, user):
        assert user.post(f"{API}/challenges/m_doesnotexist/recap").status_code == 404

    def test_recap_not_completed_400(self, user):
        mid = new_match(user)
        r = user.post(f"{API}/challenges/{mid}/recap")
        assert r.status_code == 400, r.text
        user.post(f"{API}/challenges/{mid}/decline")

    def test_recap_generate_and_cache(self, user, won_match):
        mid = won_match["match_id"]
        t = time.time()
        r = user.post(f"{API}/challenges/{mid}/recap", timeout=90)
        print(f"recap latency {time.time() - t:.1f}s")
        assert r.status_code == 200, r.text
        d = r.json()
        assert isinstance(d["recap"], str) and len(d["recap"]) > 20
        assert d["cached"] is False and d["ai_generated"] is True
        print("RECAP:", d["recap"])
        r2 = user.post(f"{API}/challenges/{mid}/recap").json()
        assert r2["cached"] is True and r2["recap"] == d["recap"]
        g = user.get(f"{API}/challenges/{mid}").json()
        assert g["recap"] == d["recap"]
