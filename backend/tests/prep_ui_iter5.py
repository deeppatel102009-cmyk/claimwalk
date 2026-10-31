# Prep for iteration 5 UI test: reset demo account, spawn London cell, print one point's coords
import requests


def _env(path, key):
    for line in open(path):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')


API = _env("/app/frontend/.env", "EXPO_PUBLIC_BACKEND_URL").rstrip("/") + "/api"
r = requests.post(f"{API}/auth/login", json={"email": "demo@stridequest.app", "password": "StrideDemo2026"})
s = requests.Session()
s.headers["Authorization"] = f"Bearer {r.json()['session_token']}"
print("reset", s.post(f"{API}/demo/reset").status_code)
d = s.post(f"{API}/real/nearby", json={"lat": 51.5007, "lng": -0.1246, "accuracy": 10}).json()
p = d["points"][0]
print(f"POINT {p['id']} {p['name']} {p['lat']} {p['lng']} coins={p['coins']}")
