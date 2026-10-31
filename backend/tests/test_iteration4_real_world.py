# StrideQuest iteration 4: real-world exploration (/api/real/nearby, /api/real/claim), cleanup on delete/reset
import os
import time
import uuid
import threading
import requests
import pytest
from pymongo import MongoClient

BASE_URL = os.environ.get("EXPO_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
LONDON = {"lat": 51.5007, "lng": -0.1246, "accuracy": 10}
PARIS = {"lat": 48.8584, "lng": 2.2945, "accuracy": 10}


def _env(key):
    for line in open("/app/backend/.env"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


mdb = MongoClient(_env("MONGO_URL"))[_env("DB_NAME")]


def register():
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "TestPass123", "name": "TEST_user"})
    assert r.status_code == 200, r.text
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
    s.uid = r.json().get("user", {}).get("user_id") or s.get(f"{API}/auth/me").json().get("user_id")
    return s


def delete(s):
    s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


@pytest.fixture(scope="module")
def user():
    s = register()
    yield s
    delete(s)


# --- nearby: auth, spawn, stability
class TestNearby:
    def test_requires_auth(self):
        r = requests.post(f"{API}/real/nearby", json=LONDON)
        assert r.status_code == 401, r.status_code

    def test_validation(self, user):
        r = user.post(f"{API}/real/nearby", json={"lat": 200, "lng": 0, "accuracy": 5})
        assert r.status_code == 422

    def test_spawn_and_stable(self, user):
        r = user.post(f"{API}/real/nearby", json=LONDON)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["claim_radius_m"] == 40 and d["claimed_today"] == 0 and d["history"] == []
        assert d["accuracy_ok"] is True
        assert len(d["points"]) == 6, len(d["points"])
        for p in d["points"]:
            assert 45 <= p["distance_m"] <= 385, p
            assert p["status"] == "available"
            assert p["id"].startswith("rw_") and p["coins"] > 0 and p["xp"] > 0
        ids1 = sorted(p["id"] for p in d["points"])
        r2 = user.post(f"{API}/real/nearby", json={**LONDON, "lat": LONDON["lat"] + 0.0001})
        ids2 = sorted(p["id"] for p in r2.json()["points"])
        assert ids1 == ids2, "re-spawned in same cell"
        assert mdb.real_spawns.count_documents({"user_id": user.uid}) == 1

    def test_accuracy_flag(self, user):
        d = user.post(f"{API}/real/nearby", json={**LONDON, "accuracy": 250}).json()
        assert d["accuracy_ok"] is False

    def test_concurrent_first_spawn_no_500(self):
        s = register()
        codes = []

        def call():
            codes.append(s.post(f"{API}/real/nearby", json={"lat": 40.7580, "lng": -73.9855, "accuracy": 10}).status_code)
        ts = [threading.Thread(target=call) for _ in range(5)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        delete(s)
        assert codes == [200] * 5, codes


# --- claim: validations, rewards, quests, challenge, speed check
class TestClaim:
    def test_claim_flow(self):
        s = register()
        try:
            # discovery challenge started before claims
            m = s.post(f"{API}/challenges", json={"type_id": "discovery", "opponent_id": "p_nova"}).json()
            mid = m["match_id"]
            time.sleep(4)
            assert s.get(f"{API}/challenges/{mid}").json()["status"] == "active"
            st0 = s.get(f"{API}/game/state").json()
            coins0, xp0, col0 = st0["player"]["coins"], st0["player"]["xp"], st0["collected"]

            pts = s.post(f"{API}/real/nearby", json=LONDON).json()["points"]
            far = max(pts, key=lambda p: p["distance_m"])
            p1, p2 = pts[0], pts[1]

            r = s.post(f"{API}/real/claim", json={**LONDON, "point_id": p1["id"], "accuracy": 150})
            assert r.status_code == 400 and "weak" in r.json()["detail"], r.text
            r = s.post(f"{API}/real/claim", json={**LONDON, "point_id": far["id"]})
            assert r.status_code == 400 and f"{far['distance_m']} m" in r.json()["detail"], r.text
            r = s.post(f"{API}/real/claim", json={**LONDON, "point_id": "rw_nope"})
            assert r.status_code == 404, r.text

            at1 = {"lat": p1["lat"], "lng": p1["lng"], "accuracy": 8}
            near = s.post(f"{API}/real/nearby", json=at1).json()
            st = {p["id"]: p["status"] for p in near["points"]}
            assert st[p1["id"]] == "claimable", st
            r = s.post(f"{API}/real/claim", json={**at1, "point_id": p1["id"]})
            assert r.status_code == 200, r.text
            assert r.json()["coins"] == p1["coins"] and r.json()["xp"] == p1["xp"]
            r = s.post(f"{API}/real/claim", json={**at1, "point_id": p1["id"]})
            assert r.status_code == 409, r.text

            near = s.post(f"{API}/real/nearby", json=at1).json()
            assert near["claimed_today"] == 1 and near["history"][0]["id"] == p1["id"]
            assert {p["id"]: p["status"] for p in near["points"]}[p1["id"]] == "claimed"

            # Second claim (walkable distance; allowed). Simulate time passage via DB so speed check passes.
            mdb.players.update_one({"user_id": s.uid}, {"$inc": {"last_real_fix.ts": -700}})
            at2 = {"lat": p2["lat"], "lng": p2["lng"], "accuracy": 8}
            r = s.post(f"{API}/real/claim", json={**at2, "point_id": p2["id"]})
            assert r.status_code == 200, r.text

            st1 = s.get(f"{API}/game/state").json()
            assert st1["player"]["coins"] == coins0 + p1["coins"] + p2["coins"]
            assert st1["player"]["xp"] == xp0 + p1["xp"] + p2["xp"]
            assert st1["collected"] == col0 + 2
            q = next(q for q in st1["quests"] if q["id"] == "q_collect")
            assert q["progress"] == 2 and q["complete"] is True, q
            mv = s.get(f"{API}/challenges/{mid}").json()
            assert mv["my_score"] == 2, mv

            # Paris jump immediately after a London claim
            paris = s.post(f"{API}/real/nearby", json=PARIS).json()["points"][0]
            r = s.post(f"{API}/real/claim", json={"lat": paris["lat"], "lng": paris["lng"], "accuracy": 8, "point_id": paris["id"]})
            assert r.status_code == 400 and "jumped unusually fast" in r.json()["detail"], r.text
            sig = mdb.players.find_one({"user_id": s.uid}, {"signals": 1})
            assert any(x.get("type") == "location_jump" for x in sig.get("signals", []))

            # Other user can't claim my point
            o = register()
            r = o.post(f"{API}/real/claim", json={**at2, "point_id": p2["id"]})
            delete(o)
            assert r.status_code == 404, r.text
        finally:
            delete(s)


# --- cleanup on account delete and demo reset
class TestCleanup:
    def test_reset_removes_spawns(self):
        s = register()
        s.post(f"{API}/real/nearby", json=LONDON)
        assert mdb.real_spawns.count_documents({"user_id": s.uid}) == 1
        assert s.post(f"{API}/demo/reset").status_code == 200
        assert mdb.real_spawns.count_documents({"user_id": s.uid}) == 0
        s.post(f"{API}/real/nearby", json=LONDON)
        uid = s.uid
        assert s.post(f"{API}/account/delete", json={"confirm": "DELETE"}).status_code == 200
        assert mdb.real_spawns.count_documents({"user_id": uid}) == 0
