# Helper (not a test): creates 2 fresh users each with a completed win match, for iteration-3 UI tests
import json, os, time, uuid, requests
API = os.environ["EXPO_BACKEND_URL"].rstrip("/") + "/api"
out = {}
for tag in ("a", "b"):
    email = f"test_ui{tag}_{uuid.uuid4().hex[:6]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "TestPass123", "name": f"TEST_ui{tag}"})
    s = requests.Session(); s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
    mid = s.post(f"{API}/challenges", json={"type_id": "steps_duel", "opponent_id": "p_nova"}).json()["match_id"]
    time.sleep(3.5); s.get(f"{API}/challenges/{mid}")
    for _ in range(2):
        s.post(f"{API}/activity/demo-steps", json={"amount": 1000}); time.sleep(1.6)
    m = s.get(f"{API}/challenges/{mid}").json()
    out[tag] = {"email": email, "password": "TestPass123", "match_id": mid, "status": m["status"], "outcome": m.get("outcome"), "show_ad": m.get("show_ad")}
print(json.dumps(out))
json.dump(out, open("/tmp/prep.json", "w"))
