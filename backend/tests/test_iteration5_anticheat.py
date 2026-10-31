# StrideQuest iteration 5: real-world anti-cheat (speed jump, daily claim cap, daily cell cap), claim response 'name'
import os
import time
import uuid
import math
from datetime import datetime, timezone
import requests
import pytest
from pymongo import MongoClient


def _env(path, key):
    for line in open(path):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or _env("/app/frontend/.env", "EXPO_PUBLIC_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"
mdb = MongoClient(_env("/app/backend/.env", "MONGO_URL"))[_env("/app/backend/.env", "DB_NAME")]
LONDON = {"lat": 51.5007, "lng": -0.1246, "accuracy": 10}


def today():
    return datetime.now(timezone.utc).date().isoformat()


def hav(a, b):
    r = 6371000
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dp, dl = math.radians(b["lat"] - a["lat"]), math.radians(b["lng"] - a["lng"])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def register():
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "TestPass123", "name": "TEST_user"})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
    s.uid = s.get(f"{API}/auth/me").json().get("user_id")
    assert s.uid
    return s


def delete(s):
    s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


def claim_at(s, pt):
    return s.post(f"{API}/real/claim", json={"point_id": pt["id"], "lat": pt["lat"], "lng": pt["lng"], "accuracy": 8})


@pytest.fixture
def user():
    s = register()
    yield s
    delete(s)


# --- claim response includes name and matches the spawned point
class TestClaimName:
    def test_claim_returns_name(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        pt = pts[0]
        r = claim_at(user, pt)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["name"] == pt["name"] and d["claimed"] == pt["id"]
        assert d["coins"] == pt["coins"] and d["xp"] == pt["xp"]
        hist = user.post(f"{API}/real/nearby", json=LONDON).json()["history"]
        assert hist[0]["name"] == pt["name"]


# --- speed check: second claim ~300 m away right after the first -> 400
class TestSpeedJump:
    def test_far_pair_back_to_back_rejected(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        pairs = sorted(((hav(a, b), a, b) for i, a in enumerate(pts) for b in pts[i + 1:]), key=lambda x: -x[0])
        dist, a, b = pairs[0]
        assert dist > 100, dist
        print(f"pair distance {dist:.0f} m")
        r1 = claim_at(user, a)
        assert r1.status_code == 200, r1.text
        r2 = claim_at(user, b)
        assert r2.status_code == 400, r2.text
        assert "jumped unusually fast" in r2.json()["detail"]
        p = mdb.players.find_one({"user_id": user.uid})
        assert any(sig.get("type") == "location_jump" for sig in p.get("signals", []))
        assert len(p["real_claimed"]) == 1
        # same point is still claimable if the window is considered passed (simulate by back-dating last fix 31 min)
        mdb.players.update_one({"user_id": user.uid}, {"$set": {"last_real_fix.ts": time.time() - 1860}})
        r3 = claim_at(user, b)
        assert r3.status_code == 200, r3.text

    def test_plausible_walk_allowed(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        a, b = pts[0], pts[1]
        d = hav(a, b)
        assert claim_at(user, a).status_code == 200
        # pretend the first claim happened long enough ago for a walk at ~1.5 m/s
        mdb.players.update_one({"user_id": user.uid}, {"$set": {"last_real_fix.ts": time.time() - d / 1.5 - 5}})
        r = claim_at(user, b)
        assert r.status_code == 200, r.text

    def test_speed_just_over_limit_rejected(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        pairs = sorted(((hav(a, b), a, b) for i, a in enumerate(pts) for b in pts[i + 1:]), key=lambda x: -x[0])
        dist, a, b = pairs[0]
        assert claim_at(user, a).status_code == 200
        # ~15 m/s -> over 12 m/s limit
        mdb.players.update_one({"user_id": user.uid}, {"$set": {"last_real_fix.ts": time.time() - dist / 15}})
        r = claim_at(user, b)
        assert r.status_code == 400, r.text


# --- daily cap of 30 real claims (seeded)
class TestDailyClaimCap:
    def test_cap_429(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        seeded = [{"id": f"rw_seed{i}", "name": "Seed", "type": "crystal", "coins": 1, "xp": 1,
                   "ts": time.time() - 10000, "date": today()} for i in range(30)]
        mdb.players.update_one({"user_id": user.uid}, {"$set": {"real_claimed": seeded}})
        coins_before = user.get(f"{API}/auth/me").json()
        r = claim_at(user, pts[0])
        assert r.status_code == 429, r.text
        assert "30" in r.json()["detail"]
        assert len(mdb.players.find_one({"user_id": user.uid})["real_claimed"]) == 30

    def test_29_still_allowed_and_old_days_ignored(self, user):
        pts = user.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        seeded = [{"id": f"rw_seed{i}", "name": "Seed", "type": "crystal", "coins": 1, "xp": 1,
                   "ts": time.time() - 10000, "date": today()} for i in range(29)]
        seeded += [{"id": f"rw_old{i}", "name": "Old", "type": "crystal", "coins": 1, "xp": 1,
                    "ts": time.time() - 200000, "date": "2020-01-01"} for i in range(10)]
        mdb.players.update_one({"user_id": user.uid}, {"$set": {"real_claimed": seeded}})
        r = claim_at(user, pts[0])
        assert r.status_code == 200, r.text
        r2 = claim_at(user, pts[1])
        assert r2.status_code == 429, r2.text


# --- daily cell cap of 25 spawn cells
class TestDailyCellCap:
    def test_cell_cap_via_requests(self, user):
        # 25 distinct cells far apart (no jumps matter for nearby)
        for i in range(25):
            r = user.post(f"{API}/real/nearby", json={"lat": 10 + i * 0.5, "lng": 20 + i * 0.5, "accuracy": 10})
            assert r.status_code == 200 and len(r.json()["points"]) == 6, (i, r.text)
        assert mdb.real_spawns.count_documents({"user_id": user.uid, "date": today()}) == 25
        r = user.post(f"{API}/real/nearby", json={"lat": -30, "lng": -60, "accuracy": 10})
        assert r.status_code == 200, r.text
        assert r.json()["points"] == []
        assert mdb.real_spawns.count_documents({"user_id": user.uid, "date": today()}) == 25
        # existing cells still return their points
        r = user.post(f"{API}/real/nearby", json={"lat": 10, "lng": 20, "accuracy": 10})
        assert len(r.json()["points"]) == 6
