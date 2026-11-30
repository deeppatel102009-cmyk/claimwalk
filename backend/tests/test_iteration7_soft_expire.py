# StrideQuest iteration 7: real_spawns has no TTL index; /real/nearby soft-expires >2-day-old spawn docs
import os
import uuid
from datetime import datetime, timedelta, timezone
import requests
import pytest
from pymongo import MongoClient

BASE_URL = os.environ.get("EXPO_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
LONDON = {"lat": 51.5007, "lng": -0.1246, "accuracy": 10}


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


def old_doc(uid, days, cell):
    d = (datetime.now(timezone.utc).date() - timedelta(days=days)).isoformat()
    return {"user_id": uid, "cell": cell, "date": d, "created_at": datetime.now(timezone.utc) - timedelta(days=days),
            "points": [{"id": f"rw_old{uuid.uuid4().hex[:6]}", "name": "Old", "type": "crystal",
                        "lat": 51.5, "lng": -0.12, "coins": 5, "xp": 5}]}


# --- index check
def test_no_ttl_index_on_real_spawns():
    idx = mdb.real_spawns.index_information()
    assert "created_at_1" in idx
    for name, spec in idx.items():
        assert "expireAfterSeconds" not in spec, f"TTL on {name}: {spec}"


@pytest.fixture(scope="module")
def users():
    a, b = register(), register()
    yield a, b
    for s in (a, b):
        s.post(f"{API}/account/delete", json={"confirm": "DELETE"})


# --- soft-expire behaviour
def test_soft_expire(users):
    a, b = users
    mdb.real_spawns.insert_many([old_doc(a.uid, 3, "old:3"), old_doc(a.uid, 2, "old:2"), old_doc(b.uid, 3, "old:b")])
    r = a.post(f"{API}/real/nearby", json=LONDON)
    assert r.status_code == 200, r.text
    assert len(r.json()["points"]) == 6
    d3 = mdb.real_spawns.find_one({"user_id": a.uid, "cell": "old:3"})
    assert d3 is not None, "old doc was deleted"
    assert d3["points"] == [] and d3.get("expired") is True
    d2 = mdb.real_spawns.find_one({"user_id": a.uid, "cell": "old:2"})
    assert len(d2["points"]) == 1 and not d2.get("expired"), "2-day-old doc should be untouched (strict <)"
    today_doc = mdb.real_spawns.find_one({"user_id": a.uid, "date": datetime.now(timezone.utc).date().isoformat()})
    assert len(today_doc["points"]) == 6 and not today_doc.get("expired")
    other = mdb.real_spawns.find_one({"user_id": b.uid, "cell": "old:b"})
    assert len(other["points"]) == 1 and not other.get("expired")


def test_expired_point_claim_404(users):
    a, _ = users
    mdb.real_spawns.insert_one(old_doc(a.uid, 5, "old:5"))
    pid = mdb.real_spawns.find_one({"user_id": a.uid, "cell": "old:5"})["points"][0]["id"]
    a.post(f"{API}/real/nearby", json=LONDON)
    r = a.post(f"{API}/real/claim", json={"lat": 51.5, "lng": -0.12, "accuracy": 10, "point_id": pid})
    assert r.status_code == 404, r.text


def test_account_delete_removes_spawns():
    s = register()
    mdb.real_spawns.insert_one(old_doc(s.uid, 3, "old:x"))
    s.post(f"{API}/real/nearby", json=LONDON)
    assert mdb.real_spawns.count_documents({"user_id": s.uid}) >= 2
    r = s.post(f"{API}/account/delete", json={"confirm": "DELETE"})
    assert r.status_code == 200, r.text
    assert mdb.real_spawns.count_documents({"user_id": s.uid}) == 0
