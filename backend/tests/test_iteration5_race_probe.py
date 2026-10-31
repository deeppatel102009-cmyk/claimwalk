# Iteration 5 probe: concurrent claims of far-apart points should not bypass the speed check / daily cap
import threading
from test_iteration5_anticheat import API, LONDON, register, delete, claim_at, hav


def test_parallel_claims_bypass_speed_check():
    s = register()
    try:
        pts = s.post(f"{API}/real/nearby", json=LONDON).json()["points"]
        codes = []
        ths = [threading.Thread(target=lambda p=p: codes.append(claim_at(s, p).status_code)) for p in pts]
        [t.start() for t in ths]
        [t.join() for t in ths]
        ok = codes.count(200)
        print("codes:", codes, "min pair dist:", min(hav(a, b) for i, a in enumerate(pts) for b in pts[i + 1:]))
        assert ok <= 1, f"{ok} far-apart claims accepted in parallel -> speed check bypassed"
    finally:
        delete(s)
