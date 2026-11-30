# Iteration 8: startup guard that drops legacy TTL index real_spawns.created_at_1 (no doc deletion) - idempotent restarts
import os
import subprocess
import time
from datetime import datetime, timezone

import pytest
import requests
from bson import json_util
from pymongo import MongoClient

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL").rstrip("/")
LOCAL = "http://localhost:8001"
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
BACKUP = "/tmp/real_spawns_backup_iter8.json"

db = MongoClient(MONGO_URL)[DB_NAME]
STATE = {}


def restart_backend():
    subprocess.run(["sudo", "supervisorctl", "restart", "backend"], check=True, capture_output=True)
    for _ in range(60):
        try:
            if requests.get(f"{LOCAL}/health", timeout=2).status_code == 200:
                return True
        except Exception:
            pass
        time.sleep(1)
    return False


def created_at_idx():
    return db.real_spawns.index_information().get("created_at_1")


@pytest.fixture(scope="module", autouse=True)
def setup_teardown():
    # backup pre-existing docs (TTL monitor could delete old ones while TTL index exists)
    existing = list(db.real_spawns.find({}))
    with open(BACKUP, "w") as f:
        f.write(json_util.dumps(existing))
    STATE["existing_ids"] = [d["_id"] for d in existing]
    now = datetime.now(timezone.utc)
    docs = [{"user_id": f"TEST_ttl_user_{i}", "cell": f"TEST_cell_{i}", "date": now.strftime("%Y-%m-%d"),
             "created_at": now, "points": []} for i in range(3)]
    STATE["test_ids"] = db.real_spawns.insert_many(docs).inserted_ids
    yield
    # cleanup only our docs
    db.real_spawns.delete_many({"_id": {"$in": STATE["test_ids"]}})
    # restore any pre-existing docs lost to TTL monitor
    present = {d["_id"] for d in db.real_spawns.find({"_id": {"$in": STATE["existing_ids"]}}, {"_id": 1})}
    lost = [d for d in existing if d["_id"] not in present]
    if lost:
        db.real_spawns.insert_many(lost)
        print(f"RESTORED {len(lost)} pre-existing docs deleted by TTL monitor")


class TestTTLGuard:
    def test_1_legacy_ttl_dropped_on_startup(self):
        before = db.real_spawns.count_documents({})
        STATE["count_before"] = before
        db.real_spawns.drop_index("created_at_1")
        db.real_spawns.create_index("created_at", expireAfterSeconds=172800)
        assert "expireAfterSeconds" in created_at_idx()
        assert restart_backend(), "backend did not come up after restart with legacy TTL index"
        idx = created_at_idx()
        assert idx is not None
        assert "expireAfterSeconds" not in idx, f"TTL still present: {idx}"
        assert db.real_spawns.count_documents({"_id": {"$in": STATE["test_ids"]}}) == 3
        after = db.real_spawns.count_documents({})
        print(f"count before={before} after={after}")
        assert after == before

    def test_2_idempotent_restart_plain_index(self):
        assert "expireAfterSeconds" not in created_at_idx()
        assert restart_backend(), "backend failed on idempotent restart"
        idx = created_at_idx()
        assert idx is not None and "expireAfterSeconds" not in idx
        assert db.real_spawns.count_documents({}) == STATE["count_before"]

    def test_3_health_public(self):
        r = requests.get(f"{LOCAL}/health", timeout=10)
        assert r.status_code == 200

    def test_4_smoke_login_game_state(self):
        s = requests.Session()
        r = s.post(f"{BASE_URL}/api/auth/login",
                   json={"email": "demo@stridequest.app", "password": "StrideDemo2026"}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        token = data.get("session_token") or data.get("token")
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        g = s.get(f"{BASE_URL}/api/game/state", headers=headers, timeout=20)
        assert g.status_code == 200, g.text
        assert isinstance(g.json(), dict) and len(g.json()) > 0
