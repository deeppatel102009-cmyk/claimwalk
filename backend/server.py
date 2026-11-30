import logging
import math
import os
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import bcrypt
import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

import game_data as G

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

app = FastAPI(title="StrideQuest API")
logger = logging.getLogger("stridequest")
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


api = APIRouter(prefix="/api")
NO_ID = {"_id": 0}
EMERGENT_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"


# ---------------------------------------------------------------- helpers
def now_ts() -> float:
    return time.time()


def today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def day_offset(n: int) -> str:
    return (datetime.now(timezone.utc).date() - timedelta(days=n)).isoformat()


def xp_for_level(n: int) -> int:
    return 150 * (n - 1) * n


def level_info(xp: int) -> dict:
    lvl = 1
    while xp >= xp_for_level(lvl + 1):
        lvl += 1
    base, nxt = xp_for_level(lvl), xp_for_level(lvl + 1)
    return {"level": lvl, "xp_into_level": xp - base, "xp_for_next": nxt - base}


def dist(a: dict, b: dict) -> float:
    return math.hypot(a["x"] - b["x"], a["y"] - b["y"])


# ---------------------------------------------------------------- auth
def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt(12)).decode()


def check_pw(pw: str, hashed: Optional[str]) -> bool:
    if not hashed:
        return False
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


async def create_session(user_id: str, provider: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    await db.user_sessions.insert_one({
        "session_token": token, "user_id": user_id, "provider": provider,
        "created_at": now, "expires_at": now + timedelta(days=7),
    })
    return token


def public_user(u: dict) -> dict:
    return {"user_id": u["user_id"], "email": u["email"], "name": u.get("name"),
            "picture": u.get("picture"), "auth_provider": u.get("auth_provider"),
            "is_demo_account": u.get("is_demo_account", False)}


async def current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "Not authenticated")
    token = auth[7:].strip()
    sess = await db.user_sessions.find_one({"session_token": token}, NO_ID)
    if not sess:
        raise HTTPException(401, "Session invalid")
    exp = sess["expires_at"]
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(401, "Session expired")
    user = await db.users.find_one({"user_id": sess["user_id"]}, NO_ID)
    if not user:
        raise HTTPException(401, "User not found")
    return user


class RegisterIn(BaseModel):
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=2, max_length=24)


class LoginIn(BaseModel):
    email: str
    password: str


class SessionIn(BaseModel):
    session_id: str


async def ensure_player(user: dict) -> dict:
    p = await db.players.find_one({"user_id": user["user_id"]}, NO_ID)
    if p:
        return p
    uname = (user.get("name") or user["email"].split("@")[0]).replace(" ", "")[:16]
    p = {
        "user_id": user["user_id"], "username": uname, "avatar": 0, "frame": None,
        "created_at": now_ts(), "coins": 250, "xp": 0, "daily_goal": 8000,
        "lifetime_steps": 0, "last_demo_ts": 0,
        "position": dict(G.HQ_POS), "moved": {"date": today(), "meters": 0},
        "visited": [G.HQ_TERRITORY], "claimed": [],
        "territory_levels": {G.HQ_TERRITORY: 1},
        "hq": {"command": 1, "walls": 1, "mine": 1, "last_collect": now_ts()},
        "inventory": [], "redemptions": [], "redeem_request_ids": [],
        "quests_claimed": {}, "matches_rewarded": {}, "wins": 0, "losses": 0,
        "settings": {
            "notif_invites": True, "notif_quests": True, "notif_results": True,
            "profile_public": True, "show_on_leaderboard": True, "share_area": False,
        },
        "last_ad_ts": 0,
        "family": {"children": []}, "signals": [],
    }
    await db.players.insert_one(dict(p))
    # Seeded SAMPLE history for the last 6 days (clearly flagged as seeded demo data)
    for i, s in enumerate([5200, 7400, 3900, 9100, 6600, 8300], start=1):
        await db.activity.update_one(
            {"user_id": user["user_id"], "date": day_offset(i)},
            {"$setOnInsert": {"demo_steps": s, "verified_steps": 0, "xp_earned": 0, "seeded": True}},
            upsert=True)
    # one incoming sample invite so the accept flow is playable
    await db.matches.insert_one({
        "match_id": f"m_{uuid.uuid4().hex[:10]}", "user_id": user["user_id"], "type_id": "steps_duel",
        "opponent_id": "p_juno", "status": "invited", "direction": "incoming",
        "created_at": now_ts(), "is_demo": True,
    })
    return p


async def upsert_user(email: str, name: str, picture: Optional[str], provider: str, extra: Optional[dict] = None) -> dict:
    email = email.lower()
    u = await db.users.find_one({"email": email}, NO_ID)
    if u:
        return u
    u = {"user_id": f"user_{uuid.uuid4().hex[:12]}", "email": email, "name": name, "picture": picture,
         "auth_provider": provider, "created_at": datetime.now(timezone.utc), **(extra or {})}
    await db.users.insert_one(dict(u))
    return u


@api.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(400, "Enter a valid email")
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "Email already registered")
    u = await upsert_user(email, body.name.strip(), None, "password", {"password_hash": hash_pw(body.password)})
    await ensure_player(u)
    return {"session_token": await create_session(u["user_id"], "password"), "user": public_user(u)}


@api.post("/auth/login")
async def login(body: LoginIn, request: Request):
    email = body.email.strip().lower()
    # Client-controlled entries come first in X-Forwarded-For; the trusted ingress appends the real client IP last.
    xff = [x.strip() for x in (request.headers.get("x-forwarded-for") or "").split(",") if x.strip()]
    ip = xff[-1] if xff else (request.client.host if request.client else "")
    key = {"email": email, "ip": ip}
    since = now_ts() - 900
    fails = await db.login_attempts.count_documents({**key, "ts": {"$gte": since}})
    if fails >= 5:
        raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
    u = await db.users.find_one({"email": email}, NO_ID)
    if not u or not check_pw(body.password, u.get("password_hash")):
        await db.login_attempts.insert_one({**key, "ts": now_ts()})
        raise HTTPException(401, "Incorrect email or password")
    await db.login_attempts.delete_many(key)
    await ensure_player(u)
    return {"session_token": await create_session(u["user_id"], "password"), "user": public_user(u)}


@api.post("/auth/session")
async def google_session(body: SessionIn):
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(EMERGENT_SESSION_URL, headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid session")
    d = r.json()
    u = await upsert_user(d["email"], d.get("name") or d["email"].split("@")[0], d.get("picture"), "google")
    await ensure_player(u)
    return {"session_token": await create_session(u["user_id"], "google"), "user": public_user(u)}


@api.get("/auth/me")
async def me(request: Request):
    u = await current_user(request)
    await ensure_player(u)
    return public_user(u)


@api.post("/auth/logout")
async def logout(request: Request):
    auth = request.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        await db.user_sessions.delete_one({"session_token": auth[7:].strip()})
    return {"ok": True}


# ---------------------------------------------------------------- player helpers
async def load(request: Request):
    u = await current_user(request)
    p = await ensure_player(u)
    return u, p


async def save(p: dict, fields: dict):
    await db.players.update_one({"user_id": p["user_id"]}, {"$set": fields})
    p.update(fields)


async def today_activity(uid: str) -> dict:
    a = await db.activity.find_one({"user_id": uid, "date": today()}, NO_ID)
    return a or {"date": today(), "demo_steps": 0, "verified_steps": 0, "xp_earned": 0}


def moved_today(p: dict) -> float:
    m = p.get("moved") or {}
    return m.get("meters", 0) if m.get("date") == today() else 0


async def walk_budget(p: dict) -> float:
    a = await today_activity(p["user_id"])
    steps = a["demo_steps"] + a["verified_steps"]
    return max(0.0, steps * G.METERS_PER_STEP - moved_today(p))


def total_claims(p: dict) -> int:
    return len(p["claimed"]) + len(p.get("real_claimed", []))


def claims_today(p: dict) -> int:
    return sum(1 for c in p["claimed"] + p.get("real_claimed", []) if c.get("date") == today())


async def add_rewards(p: dict, coins: int, xp: int):
    await db.players.update_one({"user_id": p["user_id"]}, {"$inc": {"coins": coins, "xp": xp}})
    p["coins"] += coins
    p["xp"] += xp


def hq_stats(p: dict) -> dict:
    hq = p["hq"]
    terr_sum = sum(p["territory_levels"].values())
    production = 20 * hq["mine"] + 10 * terr_sum
    defense = 20 * hq["command"] + 25 * hq["walls"] + 10 * terr_sum
    hours = min(G.HQ_STORAGE_HOURS, (now_ts() - hq["last_collect"]) / 3600)
    return {"production_per_hour": production, "defense": defense,
            "pending_coins": int(production * hours), "storage_hours": G.HQ_STORAGE_HOURS}


# ---------------------------------------------------------------- matches
def opp_skill(m: dict) -> float:
    return G.PLAYER_BY_ID[m["opponent_id"]]["skill"]


def scores_at(m: dict, p: dict, t: float) -> tuple:
    ct = G.CHALLENGE_BY_ID[m["type_id"]]
    target, dur = ct["target"], ct["duration"]
    frac = max(0.0, min(1.0, (t - m["start_at"]) / dur))
    if ct["metric"] == "steps":
        mine = p["lifetime_steps"] - m["baseline"]
    else:
        mine = total_claims(p) - m["baseline"]
    opp = target * opp_skill(m) * frac
    teammate = 0
    if ct["team"]:
        teammate = int(target * 0.35 * frac)
        mine += teammate
    if ct["metric"] == "discoveries":
        opp = math.floor(opp)
    return min(mine, target), min(int(opp), target), teammate


def evaluate_match(m: dict, p: dict, force_end: bool = False) -> bool:
    """Server-side match state machine. Returns True if changed."""
    t = now_ts()
    changed = False
    if m["status"] == "pending" and t >= m.get("accept_at", 0):
        start_match(m, p, t)
        changed = True
    if m["status"] != "active":
        return changed
    ct = G.CHALLENGE_BY_ID[m["type_id"]]
    end = m["start_at"] + ct["duration"]
    skill = opp_skill(m)
    t_opp = m["start_at"] + ct["duration"] / skill if skill >= 1 else float("inf")
    eval_t = end if force_end else min(t, end)
    mine, opp, mate = scores_at(m, p, eval_t)
    outcome = None
    if t_opp <= eval_t and mine < ct["target"]:
        outcome, done_at = "loss", t_opp
        mine, opp, mate = scores_at(m, p, t_opp)
        opp = ct["target"]
    elif mine >= ct["target"]:
        outcome, done_at = ("win" if opp < ct["target"] else "tie"), eval_t
    elif eval_t >= end:
        outcome = "win" if mine > opp else ("loss" if mine < opp else "tie")
        done_at = end
    m["my_score"], m["opp_score"], m["teammate_score"] = mine, opp, mate
    if outcome:
        rewarded = p.get("matches_rewarded", {}).get(today(), 0)
        # anti-farming: idle losses (under 25% of target) earn nothing and don't use a reward slot
        idle = outcome == "loss" and mine < ct["target"] * 0.25
        practice = idle or rewarded >= G.MAX_REWARDED_MATCHES_PER_DAY
        m.update({"status": "completed", "outcome": outcome, "completed_at": done_at,
                  "rewards": {"coins": 0, "xp": 0} if practice else dict(G.REWARDS[outcome]),
                  "practice": practice, "rewards_claimed": False, "completed_date": today()})
        p.setdefault("matches_rewarded", {})[today()] = rewarded + (0 if practice else 1)
        if outcome == "win":
            p["wins"] = p.get("wins", 0) + 1
        elif outcome == "loss":
            p["losses"] = p.get("losses", 0) + 1
    return True


def start_match(m: dict, p: dict, t: float):
    ct = G.CHALLENGE_BY_ID[m["type_id"]]
    m["status"] = "active"
    m["start_at"] = t
    m["end_at"] = t + ct["duration"]
    m["baseline"] = p["lifetime_steps"] if ct["metric"] == "steps" else total_claims(p)


async def refresh_matches(p: dict, force_id: Optional[str] = None) -> list:
    ms = await db.matches.find({"user_id": p["user_id"]}, NO_ID).sort("created_at", -1).to_list(100)
    player_dirty = False
    for m in ms:
        before_status = m["status"]
        if evaluate_match(m, p, force_end=(m["match_id"] == force_id)):
            await db.matches.update_one({"match_id": m["match_id"]}, {"$set": m})
            if before_status == "active" and m["status"] == "completed":
                player_dirty = True
    if player_dirty:
        await save(p, {"matches_rewarded": p["matches_rewarded"], "wins": p["wins"], "losses": p["losses"]})
    return ms


def match_view(m: dict, p: dict) -> dict:
    ct = G.CHALLENGE_BY_ID[m["type_id"]]
    o = G.PLAYER_BY_ID[m["opponent_id"]]
    v = {k: m.get(k) for k in ("match_id", "type_id", "status", "direction", "start_at", "end_at", "outcome",
                               "my_score", "opp_score", "teammate_score", "rewards", "rewards_claimed",
                               "practice", "completed_at", "created_at", "recap")}
    v.update({"challenge": ct, "opponent": {"id": o["id"], "name": o["name"], "level": o["level"], "color": o["color"]},
              "is_demo": True, "server_time": now_ts()})
    if ct["team"]:
        tm = G.PLAYER_BY_ID[G.TEAMMATE_ID]
        v["teammate"] = {"id": tm["id"], "name": tm["name"], "color": tm["color"]}
    if m["status"] == "active":
        v["remaining_s"] = max(0, int(m["end_at"] - now_ts()))
    v["show_ad"] = (m["status"] == "completed"
                    and now_ts() - p.get("last_ad_ts", 0) >= 900)
    return v


# ---------------------------------------------------------------- game state
def badges_for(p: dict) -> list:
    owned = {
        "b_first_steps": p["lifetime_steps"] >= 1000,
        "b_explorer": total_claims(p) >= 5,
        "b_champion": p.get("wins", 0) >= 1,
        "b_landlord": len(p["territory_levels"]) >= 3,
        "b_builder": p["hq"]["command"] >= 3,
        "b_shopper": len(p["redemptions"]) + len(p["inventory"]) >= 1,
    }
    return [{**b, "earned": owned[b["id"]]} for b in G.BADGES]


def quests_for(p: dict, act: dict, matches: list) -> list:
    vals = {
        "steps_today": act["demo_steps"] + act["verified_steps"],
        "claims_today": claims_today(p),
        "matches_today": sum(1 for m in matches if m["status"] == "completed" and m.get("completed_date") == today()),
    }
    done = p["quests_claimed"].get(today(), [])
    return [{**q, "progress": min(vals[q["metric"]], q["target"]), "complete": vals[q["metric"]] >= q["target"],
             "claimed": q["id"] in done} for q in G.DAILY_QUESTS]


def leaderboard_rows(p: dict, weekly_steps: int, scope: str) -> list:
    me = {"id": "me", "name": p["username"], "level": level_info(p["xp"])["level"], "xp": p["xp"],
          "weekly_steps": weekly_steps, "wins": p.get("wins", 0), "color": "#10B981", "is_me": True,
          "avatar": p["avatar"], "frame": p.get("frame")}
    pool = [dict(s, is_me=False, is_sample=True) for s in G.SAMPLE_PLAYERS if scope != "friends" or s["friend"]]
    pool.append(me)
    key = "weekly_steps" if scope == "weekly" else "xp"
    pool.sort(key=lambda r: r[key], reverse=True)
    out = []
    for i, r in enumerate(pool, start=1):
        out.append({"rank": i, "id": r["id"], "name": r["name"], "level": r["level"], "xp": r["xp"],
                    "weekly_steps": r["weekly_steps"], "wins": r["wins"], "color": r["color"],
                    "is_me": r["is_me"], "is_sample": not r["is_me"], "avatar": r.get("avatar"),
                    "frame": r.get("frame"), "score": r[key]})
    return out


async def week_history(uid: str) -> list:
    dates = [day_offset(i) for i in range(6, -1, -1)]
    docs = await db.activity.find({"user_id": uid, "date": {"$in": dates}}, NO_ID).to_list(10)
    by = {d["date"]: d for d in docs}
    return [{"date": d, "demo_steps": by.get(d, {}).get("demo_steps", 0),
             "verified_steps": by.get(d, {}).get("verified_steps", 0),
             "seeded": by.get(d, {}).get("seeded", False)} for d in dates]


@api.get("/game/state")
async def game_state(request: Request):
    u, p = await load(request)
    matches = await refresh_matches(p)
    act = await today_activity(p["user_id"])
    week = await week_history(p["user_id"])
    weekly = sum(d["demo_steps"] + d["verified_steps"] for d in week)
    rank = next(r["rank"] for r in leaderboard_rows(p, weekly, "global") if r["is_me"])
    claimed_ids = {c["id"] for c in p["claimed"]}
    nearby = sorted([{"id": c["id"], "name": c["name"], "type": c["type"], "coins": c["coins"],
                      "distance_m": int(dist(c, p["position"])), "locked": c["min_level"] > level_info(p["xp"])["level"]}
                     for c in G.COLLECTIBLES if c["id"] not in claimed_ids], key=lambda c: c["distance_m"])[:3]
    active = [match_view(m, p) for m in matches if m["status"] in ("active", "pending", "invited")]
    recent = [match_view(m, p) for m in matches if m["status"] == "completed"][:3]
    return {
        "user": public_user(u),
        "player": {k: p[k] for k in ("username", "avatar", "frame", "coins", "xp", "daily_goal", "lifetime_steps",
                                     "wins", "losses", "settings", "inventory")},
        "level": level_info(p["xp"]), "rank": rank,
        "today": {"demo_steps": act["demo_steps"], "verified_steps": act["verified_steps"],
                  "steps": act["demo_steps"] + act["verified_steps"], "xp_earned": act.get("xp_earned", 0)},
        "walk_budget_m": int(await walk_budget(p)),
        "nearby": nearby, "active_matches": active, "recent_matches": recent,
        "quests": quests_for(p, act, matches), "badges": badges_for(p),
        "hq": {**p["hq"], **hq_stats(p)}, "territories_owned": len(p["territory_levels"]),
        "discovered": len(p["visited"]), "total_territories": len(G.TERRITORIES),
        "collected": total_claims(p), "total_collectibles": len(G.COLLECTIBLES),
    }


# ---------------------------------------------------------------- activity
class DemoStepsIn(BaseModel):
    amount: int = Field(ge=1, le=G.DEMO_STEP_MAX_PER_ACTION)


@api.get("/activity")
async def activity(request: Request):
    _, p = await load(request)
    matches = await refresh_matches(p)
    act = await today_activity(p["user_id"])
    return {
        "today": act, "steps": act["demo_steps"] + act["verified_steps"], "daily_goal": p["daily_goal"],
        "week": await week_history(p["user_id"]),
        "demo_cap": G.DEMO_STEP_DAILY_CAP, "demo_max_per_action": G.DEMO_STEP_MAX_PER_ACTION,
        "verified_source": None, "source_note": "Demo mode: steps are simulated. No phone step data is read.",
        "active_matches": [match_view(m, p) for m in matches if m["status"] == "active"],
    }


@api.post("/activity/demo-steps")
async def add_demo_steps(body: DemoStepsIn, request: Request):
    _, p = await load(request)
    t = now_ts()
    if t - p.get("last_demo_ts", 0) < G.DEMO_STEP_COOLDOWN_S:
        raise HTTPException(429, "Slow down - demo steps have a short cooldown")
    act = await today_activity(p["user_id"])
    room = G.DEMO_STEP_DAILY_CAP - act["demo_steps"]
    if room <= 0:
        raise HTTPException(400, f"Daily demo cap of {G.DEMO_STEP_DAILY_CAP:,} steps reached")
    amount = min(body.amount, room)
    await refresh_matches(p)  # settle matches before adding (opponent may have already finished)
    before_xp_steps = act["demo_steps"] // G.XP_PER_STEPS
    new_total = act["demo_steps"] + amount
    xp = new_total // G.XP_PER_STEPS - before_xp_steps
    await db.activity.update_one({"user_id": p["user_id"], "date": today()},
                                 {"$inc": {"demo_steps": amount, "xp_earned": xp},
                                  "$setOnInsert": {"verified_steps": 0}}, upsert=True)
    # anomaly signal (logged only, never auto-punished)
    recent = [s for s in p.get("signals", []) if t - s["ts"] < 60]
    if sum(s.get("steps", 0) for s in recent) + amount > 5000:
        await db.players.update_one({"user_id": p["user_id"]},
                                    {"$push": {"signals": {"$each": [{"ts": t, "type": "burst_steps", "steps": amount}], "$slice": -50}}})
    else:
        await db.players.update_one({"user_id": p["user_id"]},
                                    {"$push": {"signals": {"$each": [{"ts": t, "type": "demo_steps", "steps": amount}], "$slice": -50}}})
    await db.players.update_one({"user_id": p["user_id"]},
                                {"$inc": {"lifetime_steps": amount, "xp": xp}, "$set": {"last_demo_ts": t}})
    p["lifetime_steps"] += amount
    p["xp"] += xp
    await refresh_matches(p)
    return {"added": amount, "xp_earned": xp, "demo_steps_today": new_total, "capped": amount < body.amount}


class GoalIn(BaseModel):
    goal: int = Field(ge=1000, le=50000)


@api.patch("/activity/goal")
async def set_goal(body: GoalIn, request: Request):
    _, p = await load(request)
    await save(p, {"daily_goal": body.goal})
    return {"daily_goal": body.goal}


# ---------------------------------------------------------------- map
class MoveIn(BaseModel):
    target_id: str


class ClaimIn(BaseModel):
    point_id: str


@api.get("/map")
async def get_map(request: Request):
    _, p = await load(request)
    lvl = level_info(p["xp"])["level"]
    claimed = {c["id"]: c for c in p["claimed"]}
    pts = []
    for c in G.COLLECTIBLES:
        d = dist(c, p["position"])
        status = "claimed" if c["id"] in claimed else ("locked" if c["min_level"] > lvl else
                 ("claimable" if d <= G.CLAIM_RADIUS_M else "available"))
        pts.append({**c, "status": status, "distance_m": int(d), "discovered": c["territory_id"] in p["visited"]})
    terrs = [{**t, "discovered": t["id"] in p["visited"], "owned": t["id"] in p["territory_levels"],
              "level": p["territory_levels"].get(t["id"], 0), "is_hq": t["id"] == G.HQ_TERRITORY} for t in G.TERRITORIES]
    history = sorted([{**claimed[k], "name": G.COLLECTIBLES_BY_ID[k]["name"], "type": G.COLLECTIBLES_BY_ID[k]["type"]}
                      for k in claimed], key=lambda c: c["ts"], reverse=True)
    return {"width": G.MAP_W, "height": G.MAP_H, "player": p["position"], "hq": G.HQ_POS,
            "points": pts, "territories": terrs, "history": history,
            "walk_budget_m": int(await walk_budget(p)), "claim_radius_m": G.CLAIM_RADIUS_M,
            "meters_per_step": G.METERS_PER_STEP, "discovered": len(p["visited"]), "total_territories": len(G.TERRITORIES),
            "simulated": True, "note": "Simulated demo map. Not based on your real location."}


@api.post("/map/move")
async def map_move(body: MoveIn, request: Request):
    _, p = await load(request)
    target = G.HQ_POS if body.target_id == "hq" else G.COLLECTIBLES_BY_ID.get(body.target_id)
    if not target:
        raise HTTPException(404, "Unknown location")
    d = dist(target, p["position"])
    budget = await walk_budget(p)
    if d > budget + 0.5:
        need = math.ceil((d - budget) / G.METERS_PER_STEP)
        raise HTTPException(400, f"Not enough walking distance. Walk {need:,} more steps to reach it.")
    tid = G.territory_id_at(target["x"], target["y"])
    new_area = tid not in p["visited"]
    visited = p["visited"] + [tid] if new_area else p["visited"]
    await save(p, {"position": {"x": target["x"], "y": target["y"]},
                   "moved": {"date": today(), "meters": moved_today(p) + d}, "visited": visited})
    return {"position": p["position"], "meters": int(d), "new_area": new_area}


@api.post("/map/claim")
async def map_claim(body: ClaimIn, request: Request):
    _, p = await load(request)
    c = G.COLLECTIBLES_BY_ID.get(body.point_id)
    if not c:
        raise HTTPException(404, "Unknown collectible")
    if c["min_level"] > level_info(p["xp"])["level"]:
        raise HTTPException(403, f"Locked - reach level {c['min_level']} first")
    if dist(c, p["position"]) > G.CLAIM_RADIUS_M:
        raise HTTPException(400, "Too far away - walk to this point first")
    entry = {"id": c["id"], "ts": now_ts(), "date": today(), "coins": c["coins"], "xp": c["xp"]}
    # atomic duplicate-claim protection
    res = await db.players.update_one({"user_id": p["user_id"], "claimed.id": {"$ne": c["id"]}},
                                      {"$push": {"claimed": entry}, "$inc": {"coins": c["coins"], "xp": c["xp"]}})
    if res.modified_count == 0:
        raise HTTPException(409, "Already claimed")
    p["claimed"].append(entry)
    new_territory = c["territory_id"] not in p["territory_levels"]
    if new_territory:
        await db.players.update_one({"user_id": p["user_id"]}, {"$set": {f"territory_levels.{c['territory_id']}": 1}})
    await refresh_matches(p)
    tname = next(t["name"] for t in G.TERRITORIES if t["id"] == c["territory_id"])
    return {"claimed": c["id"], "coins": c["coins"], "xp": c["xp"], "new_territory": new_territory, "territory_name": tname}


# ---------------------------------------------------------------- real-world exploration
REAL_CELL_DEG = 0.004          # ~450 m spawn cells
REAL_CLAIM_RADIUS_M = 40
REAL_MAX_ACCURACY_M = 100
REAL_POINTS_PER_CELL = 6
REAL_MAX_SPEED_MS = 12         # ~43 km/h; faster than this between claims = implausible jump
REAL_SPEED_WINDOW_S = 1800
REAL_DAILY_CLAIM_CAP = 30
REAL_DAILY_CELL_CAP = 25       # limits spawning from faked locations
REAL_NAMES = {
    "crystal": ["Street Shard", "Glow Crystal", "Emerald Shard"],
    "relic": ["Lost Compass", "Brass Key", "Old Coin"],
    "chest": ["Supply Cache", "Explorer Chest"],
    "landmark": ["Waypoint Beacon", "Signal Tower"],
}
REAL_REWARDS = {"crystal": (30, 40), "relic": (45, 60), "chest": (60, 55), "landmark": (90, 100)}


class GeoIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float = Field(ge=0, le=100000)


class RealClaimIn(GeoIn):
    point_id: str


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def cell_key(lat: float, lng: float) -> str:
    return f"{math.floor(lat / REAL_CELL_DEG)}:{math.floor(lng / REAL_CELL_DEG)}"


async def ensure_spawn(uid: str, lat: float, lng: float) -> None:
    """Spawns collectibles around the player's position the first time they enter a cell today."""
    key = cell_key(lat, lng)
    if await db.real_spawns.find_one({"user_id": uid, "cell": key, "date": today()}, {"_id": 1}):
        return
    if await db.real_spawns.count_documents({"user_id": uid, "date": today()}) >= REAL_DAILY_CELL_CAP:
        return
    import random
    rng = random.Random(f"{uid}:{key}:{today()}")
    pts = []
    for i in range(REAL_POINTS_PER_CELL):
        dist_m = rng.uniform(50, 380)
        bearing = rng.uniform(0, 2 * math.pi)
        dlat = (dist_m * math.cos(bearing)) / 111320
        dlng = (dist_m * math.sin(bearing)) / (111320 * max(0.2, math.cos(math.radians(lat))))
        t = rng.choices(["crystal", "relic", "chest", "landmark"], weights=[4, 3, 2, 1])[0]
        coins, xp = REAL_REWARDS[t]
        pts.append({"id": f"rw_{uuid.uuid4().hex[:10]}", "name": rng.choice(REAL_NAMES[t]), "type": t,
                    "lat": round(lat + dlat, 6), "lng": round(lng + dlng, 6), "coins": coins, "xp": xp})
    await db.real_spawns.update_one(
        {"user_id": uid, "cell": key, "date": today()},
        {"$setOnInsert": {"points": pts, "created_at": datetime.now(timezone.utc)}}, upsert=True)


def neighbour_cells(lat: float, lng: float) -> list:
    r, c = math.floor(lat / REAL_CELL_DEG), math.floor(lng / REAL_CELL_DEG)
    return [f"{r + i}:{c + j}" for i in (-1, 0, 1) for j in (-1, 0, 1)]


@api.post("/real/nearby")
async def real_nearby(body: GeoIn, request: Request):
    """Location is sent in the body (never the URL) and is not stored; only spawned points are kept for 48h."""
    _, p = await load(request)
    # privacy: soft-expire this player's spawn spots older than 2 days by clearing their coordinates
    cutoff = (datetime.now(timezone.utc).date() - timedelta(days=2)).isoformat()
    await db.real_spawns.update_many({"user_id": p["user_id"], "date": {"$lt": cutoff}, "expired": {"$ne": True}},
                                     {"$set": {"points": [], "expired": True}})
    await ensure_spawn(p["user_id"], body.lat, body.lng)
    docs = await db.real_spawns.find({"user_id": p["user_id"], "date": today(),
                                      "cell": {"$in": neighbour_cells(body.lat, body.lng)}}, NO_ID).to_list(20)
    claimed = {c["id"] for c in p.get("real_claimed", [])}
    pts = []
    for d in docs:
        for pt in d["points"]:
            dm = haversine_m(body.lat, body.lng, pt["lat"], pt["lng"])
            if dm > 1500:
                continue
            pts.append({**pt, "distance_m": int(dm),
                        "status": "claimed" if pt["id"] in claimed else ("claimable" if dm <= REAL_CLAIM_RADIUS_M else "available")})
    history = sorted([c for c in p.get("real_claimed", []) if c.get("date") == today()], key=lambda c: c["ts"], reverse=True)
    return {"points": pts, "claim_radius_m": REAL_CLAIM_RADIUS_M, "claimed_today": len(history),
            "history": history, "accuracy_ok": body.accuracy <= REAL_MAX_ACCURACY_M}


@api.post("/real/claim")
async def real_claim(body: RealClaimIn, request: Request):
    _, p = await load(request)
    if body.accuracy > REAL_MAX_ACCURACY_M:
        raise HTTPException(400, f"GPS signal too weak (±{int(body.accuracy)} m). Move to open sky and try again.")
    doc = await db.real_spawns.find_one({"user_id": p["user_id"], "points.id": body.point_id}, NO_ID)
    if not doc:
        raise HTTPException(404, "This collectible has expired or doesn't exist")
    pt = next(x for x in doc["points"] if x["id"] == body.point_id)
    dm = haversine_m(body.lat, body.lng, pt["lat"], pt["lng"])
    if dm > REAL_CLAIM_RADIUS_M:
        raise HTTPException(400, f"You're {int(dm)} m away - get within {REAL_CLAIM_RADIUS_M} m to claim it.")
    t = now_ts()
    if sum(1 for c in p.get("real_claimed", []) if c.get("date") == today()) >= REAL_DAILY_CLAIM_CAP:
        raise HTTPException(429, f"Daily limit of {REAL_DAILY_CLAIM_CAP} real-world claims reached. New ones tomorrow!")
    last = p.get("last_real_fix")
    if last and t - last["ts"] < REAL_SPEED_WINDOW_S:
        speed = haversine_m(last["lat"], last["lng"], body.lat, body.lng) / max(1.0, t - last["ts"])
        if speed > REAL_MAX_SPEED_MS:
            await db.players.update_one({"user_id": p["user_id"]}, {"$push": {"signals": {"$each": [
                {"ts": t, "type": "location_jump", "speed_ms": round(speed, 1)}], "$slice": -50}}})
            raise HTTPException(400, "Your location jumped unusually fast. Walk there normally and try again shortly.")
    entry = {"id": pt["id"], "name": pt["name"], "type": pt["type"], "coins": pt["coins"], "xp": pt["xp"],
             "ts": t, "date": today()}
    res = await db.players.update_one(
        {"user_id": p["user_id"], "real_claimed.id": {"$ne": pt["id"]}},
        {"$push": {"real_claimed": entry}, "$inc": {"coins": pt["coins"], "xp": pt["xp"]},
         "$set": {"last_real_fix": {"lat": round(body.lat, 5), "lng": round(body.lng, 5), "ts": t}}})
    if res.modified_count == 0:
        raise HTTPException(409, "Already claimed")
    p.setdefault("real_claimed", []).append(entry)
    await refresh_matches(p)
    return {"claimed": pt["id"], "name": pt["name"], "coins": pt["coins"], "xp": pt["xp"]}


# ---------------------------------------------------------------- challenges
class NewMatchIn(BaseModel):
    type_id: str
    opponent_id: str


@api.get("/challenges")
async def challenges(request: Request):
    _, p = await load(request)
    ms = await refresh_matches(p)
    return {
        "types": G.CHALLENGE_TYPES,
        "opponents": [{k: o[k] for k in ("id", "name", "level", "color", "friend", "wins")} for o in G.SAMPLE_PLAYERS
                      if o["id"] != G.TEAMMATE_ID],
        "matches": [match_view(m, p) for m in ms],
        "rewards": G.REWARDS,
        "rewarded_today": p.get("matches_rewarded", {}).get(today(), 0),
        "max_rewarded_per_day": G.MAX_REWARDED_MATCHES_PER_DAY,
    }


@api.post("/challenges")
async def create_match(body: NewMatchIn, request: Request):
    _, p = await load(request)
    if body.type_id not in G.CHALLENGE_BY_ID or body.opponent_id not in G.PLAYER_BY_ID or body.opponent_id == G.TEAMMATE_ID:
        raise HTTPException(400, "Invalid challenge or opponent")
    ms = await refresh_matches(p)
    if sum(1 for m in ms if m["status"] in ("active", "pending")) >= 3:
        raise HTTPException(400, "You already have 3 challenges running. Finish one first.")
    m = {"match_id": f"m_{uuid.uuid4().hex[:10]}", "user_id": p["user_id"], "type_id": body.type_id,
         "opponent_id": body.opponent_id, "status": "pending", "direction": "outgoing",
         "created_at": now_ts(), "accept_at": now_ts() + 3, "is_demo": True}
    await db.matches.insert_one(dict(m))
    return match_view(m, p)


async def get_match_doc(p: dict, match_id: str) -> dict:
    m = await db.matches.find_one({"match_id": match_id, "user_id": p["user_id"]}, NO_ID)
    if not m:
        raise HTTPException(404, "Challenge not found")
    return m


@api.get("/challenges/{match_id}")
async def get_match(match_id: str, request: Request):
    _, p = await load(request)
    await get_match_doc(p, match_id)
    await refresh_matches(p)
    return match_view(await get_match_doc(p, match_id), p)


@api.post("/challenges/{match_id}/accept")
async def accept_match(match_id: str, request: Request):
    _, p = await load(request)
    m = await get_match_doc(p, match_id)
    if m["status"] != "invited":
        raise HTTPException(400, "This invite is no longer open")
    start_match(m, p, now_ts())
    await db.matches.update_one({"match_id": match_id}, {"$set": m})
    return match_view(m, p)


@api.post("/challenges/{match_id}/decline")
async def decline_match(match_id: str, request: Request):
    _, p = await load(request)
    m = await get_match_doc(p, match_id)
    if m["status"] not in ("invited", "pending"):
        raise HTTPException(400, "Only open invites can be declined")
    await db.matches.delete_one({"match_id": match_id})
    return {"ok": True}


@api.post("/challenges/{match_id}/finish")
async def finish_match(match_id: str, request: Request):
    """Demo fast-forward: jumps the simulated clock to the end of the match."""
    _, p = await load(request)
    await refresh_matches(p)  # settle pending -> active before checking
    m = await get_match_doc(p, match_id)
    if m["status"] != "active":
        raise HTTPException(400, "Only active challenges can be fast-forwarded")
    await refresh_matches(p, force_id=match_id)
    return match_view(await get_match_doc(p, match_id), p)


@api.post("/challenges/{match_id}/claim")
async def claim_match(match_id: str, request: Request):
    _, p = await load(request)
    m = await get_match_doc(p, match_id)
    if m["status"] != "completed":
        raise HTTPException(400, "Challenge not finished yet")
    res = await db.matches.update_one({"match_id": match_id, "rewards_claimed": False}, {"$set": {"rewards_claimed": True}})
    if res.modified_count == 0:
        raise HTTPException(409, "Rewards already collected")
    await add_rewards(p, m["rewards"]["coins"], m["rewards"]["xp"])
    return {"coins": m["rewards"]["coins"], "xp": m["rewards"]["xp"], "balance": p["coins"]}


RECAP_DAILY_LIMIT = 20
RECAP_MODEL = ("openai", "gpt-5.6-terra")


@api.post("/challenges/{match_id}/recap")
async def match_recap(match_id: str, request: Request):
    """AI-written recap of a finished match. Generated once per match, then cached."""
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

    _, p = await load(request)
    m = await get_match_doc(p, match_id)
    if m["status"] != "completed":
        raise HTTPException(400, "Recaps are available after the match ends")
    if m.get("recap"):
        return {"recap": m["recap"], "cached": True, "ai_generated": True}
    used = await db.matches.count_documents({"user_id": p["user_id"], "recap_date": today()})
    if used >= RECAP_DAILY_LIMIT:
        raise HTTPException(429, f"Daily limit of {RECAP_DAILY_LIMIT} AI recaps reached")
    # atomic lock (expires after 90s) so concurrent requests can't both call the model
    lock = await db.matches.update_one(
        {"match_id": match_id, "recap": {"$exists": False},
         "$or": [{"recap_lock": {"$exists": False}}, {"recap_lock": {"$lt": now_ts() - 90}}]},
        {"$set": {"recap_lock": now_ts()}})
    if lock.modified_count == 0:
        raise HTTPException(409, "A recap is already being written. Try again in a moment.")
    ct = G.CHALLENGE_BY_ID[m["type_id"]]
    opp = G.PLAYER_BY_ID[m["opponent_id"]]
    unit = "steps" if ct["metric"] == "steps" else "collectibles"
    # Only game facts go to the model: usernames, mode, scores. No email, location or account data.
    facts = (
        f"Mode: {ct['name']} (first to {ct['target']} {unit}). "
        f"Player: {p['username']}{' with teammate ' + G.PLAYER_BY_ID[G.TEAMMATE_ID]['name'] if ct['team'] else ''}. "
        f"Rival: {opp['name']} (a fictional sample player). "
        f"Final score: {m['my_score']} vs {m['opp_score']} {unit}. "
        f"Result for the player: {m['outcome']}. Rewards: {m['rewards']['coins']} coins, {m['rewards']['xp']} XP."
    )
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=f"recap_{match_id}",
        system_message=(
            "You write punchy, family-friendly recaps for StrideQuest, a walking strategy game. "
            "Write 3-4 short sentences (max 70 words) like an energetic sports commentator. "
            "Use only the facts given; do not invent real places, times or personal details. "
            "Be encouraging on a loss. No emojis, no hashtags."
        ),
    ).with_model(*RECAP_MODEL)
    parts: list[str] = []
    try:
        async for ev in chat.stream_message(UserMessage(text=facts)):
            if isinstance(ev, TextDelta):
                parts.append(ev.content)
            elif isinstance(ev, StreamDone):
                break
    except Exception as e:  # external service boundary
        logger.warning("recap generation failed: %s", e)
        await db.matches.update_one({"match_id": match_id}, {"$unset": {"recap_lock": ""}})
        raise HTTPException(502, "The AI recap service is unavailable. Try again shortly.")
    text = "".join(parts).strip()
    if not text:
        await db.matches.update_one({"match_id": match_id}, {"$unset": {"recap_lock": ""}})
        raise HTTPException(502, "The AI returned an empty recap. Try again.")
    await db.matches.update_one({"match_id": match_id}, {"$set": {"recap": text, "recap_date": today()}, "$unset": {"recap_lock": ""}})
    return {"recap": text, "cached": False, "ai_generated": True}


@api.post("/ads/impression")
async def ad_impression(request: Request):
    _, p = await load(request)
    await save(p, {"last_ad_ts": now_ts()})
    return {"ok": True}


# ---------------------------------------------------------------- quests
@api.post("/quests/{quest_id}/claim")
async def claim_quest(quest_id: str, request: Request):
    _, p = await load(request)
    ms = await refresh_matches(p)
    act = await today_activity(p["user_id"])
    q = next((q for q in quests_for(p, act, ms) if q["id"] == quest_id), None)
    if not q:
        raise HTTPException(404, "Unknown quest")
    if not q["complete"]:
        raise HTTPException(400, "Quest not complete yet")
    res = await db.players.update_one({"user_id": p["user_id"], f"quests_claimed.{today()}": {"$ne": quest_id}},
                                      {"$push": {f"quests_claimed.{today()}": quest_id}, "$inc": {"coins": q["coins"], "xp": q["xp"]}})
    if res.modified_count == 0:
        raise HTTPException(409, "Quest reward already claimed")
    return {"coins": q["coins"], "xp": q["xp"]}


# ---------------------------------------------------------------- leaderboard
@api.get("/leaderboard")
async def leaderboard(request: Request, scope: str = "global"):
    if scope not in ("global", "friends", "weekly"):
        raise HTTPException(400, "Invalid scope")
    _, p = await load(request)
    week = await week_history(p["user_id"])
    weekly = sum(d["demo_steps"] + d["verified_steps"] for d in week)
    rows = leaderboard_rows(p, weekly, scope)
    return {"scope": scope, "rows": rows, "me": next(r for r in rows if r["is_me"]),
            "metric": "Weekly steps (demo)" if scope == "weekly" else "XP",
            "note": "Sample players. Your steps are demo steps, not verified."}


# ---------------------------------------------------------------- shop
class RedeemIn(BaseModel):
    item_id: str
    request_id: str = Field(min_length=8, max_length=64)


@api.get("/shop")
async def shop(request: Request):
    _, p = await load(request)
    lvl = level_info(p["xp"])["level"]
    stock = {s["item_id"]: s["stock"] for s in await db.shop_stock.find({}, NO_ID).to_list(100)}
    items = []
    for it in G.SHOP_ITEMS:
        left = stock.get(it["id"], it["stock"])
        owned = it["kind"] != "real" and it["id"] in p["inventory"]
        if it.get("requires_verified"):
            avail = "unavailable"
        elif it["stock"] is not None and left <= 0:
            avail = "out_of_stock"
        elif owned:
            avail = "owned"
        elif it["min_level"] > lvl:
            avail = "level_locked"
        else:
            avail = "available"
        items.append({**it, "stock_left": left, "availability": avail, "affordable": p["coins"] >= it["cost"],
                      "is_demo": it["kind"] == "real"})
    return {"categories": G.SHOP_CATEGORIES, "items": items, "coins": p["coins"], "level": lvl,
            "redemptions": list(reversed(p["redemptions"]))}


@api.post("/shop/redeem")
async def redeem(body: RedeemIn, request: Request):
    _, p = await load(request)
    it = G.SHOP_BY_ID.get(body.item_id)
    if not it:
        raise HTTPException(404, "Unknown item")
    if body.request_id in p.get("redeem_request_ids", []):
        raise HTTPException(409, "Duplicate request ignored")
    if it.get("requires_verified"):
        raise HTTPException(403, "Requires verified activity and a real reward supplier - not available in demo")
    if it["min_level"] > level_info(p["xp"])["level"]:
        raise HTTPException(403, f"Requires level {it['min_level']}")
    if it["kind"] != "real" and it["id"] in p["inventory"]:
        raise HTTPException(409, "Already owned")
    if it["stock"] is not None:
        await db.shop_stock.update_one({"item_id": it["id"]}, {"$setOnInsert": {"stock": it["stock"]}}, upsert=True)
        s = await db.shop_stock.find_one_and_update({"item_id": it["id"], "stock": {"$gt": 0}}, {"$inc": {"stock": -1}})
        if not s:
            raise HTTPException(400, "Out of stock")
    res = await db.players.update_one(
        {"user_id": p["user_id"], "coins": {"$gte": it["cost"]}, "redeem_request_ids": {"$ne": body.request_id}},
        {"$inc": {"coins": -it["cost"]}, "$push": {"redeem_request_ids": {"$each": [body.request_id], "$slice": -100}}})
    if res.modified_count == 0:
        if it["stock"] is not None:
            await db.shop_stock.update_one({"item_id": it["id"]}, {"$inc": {"stock": 1}})
        raise HTTPException(400, "Not enough coins")
    record = {"id": f"r_{uuid.uuid4().hex[:8]}", "item_id": it["id"], "name": it["name"], "cost": it["cost"],
              "ts": now_ts(), "kind": it["kind"]}
    if it["kind"] == "real":
        record["mock_code"] = f"DEMO-{uuid.uuid4().hex[:6].upper()}"
        record["status"] = "mock_issued"
        await db.players.update_one({"user_id": p["user_id"]}, {"$push": {"redemptions": record}})
    else:
        await db.players.update_one({"user_id": p["user_id"]}, {"$push": {"inventory": it["id"]}})
    return {"record": record, "balance": p["coins"] - it["cost"]}


# ---------------------------------------------------------------- HQ & territories
class UpgradeIn(BaseModel):
    module: str


@api.get("/hq")
async def hq(request: Request):
    _, p = await load(request)
    mods = [{"id": k, "name": v["name"], "level": p["hq"][k], "max": v["max"],
             "cost": v["base_cost"] * p["hq"][k]} for k, v in G.HQ_MODULES.items()]
    names = {t["id"]: t["name"] for t in G.TERRITORIES}
    terrs = [{"id": tid, "name": names[tid], "level": lvl, "max": G.TERRITORY_MAX_LEVEL,
              "cost": 100 * lvl, "production": 10 * lvl, "defense": 10 * lvl, "is_hq": tid == G.HQ_TERRITORY}
             for tid, lvl in p["territory_levels"].items()]
    return {"modules": mods, "territories": terrs, "coins": p["coins"], **hq_stats(p),
            "last_collect": p["hq"]["last_collect"]}


@api.post("/hq/upgrade")
async def hq_upgrade(body: UpgradeIn, request: Request):
    _, p = await load(request)
    mod = G.HQ_MODULES.get(body.module)
    if not mod:
        raise HTTPException(404, "Unknown module")
    lvl = p["hq"][body.module]
    if lvl >= mod["max"]:
        raise HTTPException(400, "Already at max level")
    if body.module != "command" and lvl >= p["hq"]["command"] + 2:
        raise HTTPException(400, "Upgrade the Command Center first")
    cost = mod["base_cost"] * lvl
    res = await db.players.update_one({"user_id": p["user_id"], "coins": {"$gte": cost}, f"hq.{body.module}": lvl},
                                      {"$inc": {"coins": -cost, f"hq.{body.module}": 1}})
    if res.modified_count == 0:
        raise HTTPException(400, "Not enough coins")
    return {"module": body.module, "level": lvl + 1, "cost": cost}


@api.post("/territories/{tid}/upgrade")
async def territory_upgrade(tid: str, request: Request):
    _, p = await load(request)
    if tid not in p["territory_levels"]:
        raise HTTPException(403, "You don't own this territory")
    lvl = p["territory_levels"][tid]
    if lvl >= G.TERRITORY_MAX_LEVEL:
        raise HTTPException(400, "Territory at max level")
    cost = 100 * lvl
    res = await db.players.update_one({"user_id": p["user_id"], "coins": {"$gte": cost}, f"territory_levels.{tid}": lvl},
                                      {"$inc": {"coins": -cost, f"territory_levels.{tid}": 1}})
    if res.modified_count == 0:
        raise HTTPException(400, "Not enough coins")
    return {"territory": tid, "level": lvl + 1, "cost": cost}


@api.post("/hq/collect")
async def hq_collect(request: Request):
    _, p = await load(request)
    stats = hq_stats(p)
    if stats["pending_coins"] < 1:
        raise HTTPException(400, "Nothing to collect yet")
    res = await db.players.update_one({"user_id": p["user_id"], "hq.last_collect": p["hq"]["last_collect"]},
                                      {"$set": {"hq.last_collect": now_ts()}, "$inc": {"coins": stats["pending_coins"]}})
    if res.modified_count == 0:
        raise HTTPException(409, "Already collected")
    return {"collected": stats["pending_coins"]}


# ---------------------------------------------------------------- profile & settings
class ProfileIn(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=16)
    avatar: Optional[int] = Field(default=None, ge=0, le=5)
    frame: Optional[str] = None


@api.patch("/profile")
async def update_profile(body: ProfileIn, request: Request):
    _, p = await load(request)
    upd = {}
    if body.username is not None:
        name = body.username.strip()
        if not name.replace("_", "").replace(".", "").isalnum():
            raise HTTPException(400, "Use letters, numbers, _ or . only")
        upd["username"] = name
    if body.avatar is not None:
        upd["avatar"] = body.avatar
    if body.frame is not None:
        if body.frame == "none":
            upd["frame"] = None
        elif body.frame in p["inventory"] and G.SHOP_BY_ID[body.frame]["kind"] == "frame":
            upd["frame"] = body.frame
        else:
            raise HTTPException(403, "You don't own this frame")
    if upd:
        await save(p, upd)
    return {k: p[k] for k in ("username", "avatar", "frame")}


SETTING_KEYS = {"notif_invites", "notif_quests", "notif_results", "profile_public", "show_on_leaderboard", "share_area"}


@api.patch("/settings")
async def update_settings(body: dict, request: Request):
    _, p = await load(request)
    s = dict(p["settings"])
    for k, v in body.items():
        if k in SETTING_KEYS and isinstance(v, bool):
            s[k] = v
    await save(p, {"settings": s})
    return s


class ReportIn(BaseModel):
    category: str = Field(min_length=2, max_length=40)
    message: str = Field(min_length=5, max_length=1000)


@api.post("/reports")
async def report(body: ReportIn, request: Request):
    _, p = await load(request)
    rid = f"rep_{uuid.uuid4().hex[:8]}"
    await db.reports.insert_one({"report_id": rid, "user_id": p["user_id"], "category": body.category,
                                 "message": body.message, "ts": now_ts()})
    return {"report_id": rid}


class DeleteIn(BaseModel):
    confirm: str


@api.post("/account/delete")
async def delete_account(body: DeleteIn, request: Request):
    u, _ = await load(request)
    if body.confirm != "DELETE":
        raise HTTPException(400, "Type DELETE to confirm")
    uid = u["user_id"]
    for coll in ("players", "activity", "matches", "user_sessions", "reports", "real_spawns"):
        await db[coll].delete_many({"user_id": uid})
    await db.users.delete_one({"user_id": uid})
    return {"deleted": True}


# ---------------------------------------------------------------- family (mock)
class ChildIn(BaseModel):
    name: str = Field(min_length=2, max_length=16)
    age: int = Field(ge=6, le=17)


class ChildPatch(BaseModel):
    approve_challenges: Optional[bool] = None
    approve_rewards: Optional[bool] = None
    daily_minutes: Optional[int] = Field(default=None, ge=15, le=240)
    leaderboard_visible: Optional[bool] = None


@api.get("/family")
async def family(request: Request):
    _, p = await load(request)
    return {"children": p["family"]["children"], "mock": True,
            "note": "Mock family accounts. Parental identity and consent are NOT verified in this demo."}


@api.post("/family/children")
async def add_child(body: ChildIn, request: Request):
    _, p = await load(request)
    if len(p["family"]["children"]) >= 5:
        raise HTTPException(400, "Up to 5 child profiles")
    child = {"id": f"ch_{uuid.uuid4().hex[:8]}", "name": body.name.strip(), "age": body.age,
             "approve_challenges": True, "approve_rewards": True, "daily_minutes": 60,
             "leaderboard_visible": False, "share_location": False, "direct_messages": False,
             "link_code": secrets.token_hex(3).upper(),
             "pending": [{"id": f"ap_{uuid.uuid4().hex[:6]}", "kind": "challenge", "label": "Step Duel vs JunoWalks (sample)"},
                         {"id": f"ap_{uuid.uuid4().hex[:6]}", "kind": "reward", "label": "Neon Avatar Frame - 300 coins"}]}
    await db.players.update_one({"user_id": p["user_id"]}, {"$push": {"family.children": child}})
    return child


@api.patch("/family/children/{cid}")
async def patch_child(cid: str, body: ChildPatch, request: Request):
    _, p = await load(request)
    kids = p["family"]["children"]
    child = next((c for c in kids if c["id"] == cid), None)
    if not child:
        raise HTTPException(404, "Child profile not found")
    child.update({k: v for k, v in body.model_dump().items() if v is not None})
    await save(p, {"family": {"children": kids}})
    return child


@api.post("/family/children/{cid}/approvals/{aid}")
async def decide_approval(cid: str, aid: str, body: dict, request: Request):
    _, p = await load(request)
    kids = p["family"]["children"]
    child = next((c for c in kids if c["id"] == cid), None)
    if not child or not any(a["id"] == aid for a in child["pending"]):
        raise HTTPException(404, "Approval not found")
    child["pending"] = [a for a in child["pending"] if a["id"] != aid]
    await save(p, {"family": {"children": kids}})
    return {"ok": True, "approved": bool(body.get("approve"))}


@api.delete("/family/children/{cid}")
async def unlink_child(cid: str, request: Request):
    _, p = await load(request)
    kids = [c for c in p["family"]["children"] if c["id"] != cid]
    if len(kids) == len(p["family"]["children"]):
        raise HTTPException(404, "Child profile not found")
    await save(p, {"family": {"children": kids}})
    return {"ok": True}


@api.post("/demo/reset")
async def reset_demo(request: Request):
    """Reset this account's demo progress (keeps login)."""
    u, _ = await load(request)
    uid = u["user_id"]
    for coll in ("players", "activity", "matches", "real_spawns"):
        await db[coll].delete_many({"user_id": uid})
    await ensure_player(u)
    return {"ok": True}


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("user_id")
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.players.create_index("user_id", unique=True)
    await db.activity.create_index([("user_id", 1), ("date", 1)], unique=True)
    await db.matches.create_index("match_id", unique=True)
    await db.matches.create_index("user_id")
    await db.real_spawns.create_index([("user_id", 1), ("cell", 1), ("date", 1)], unique=True)
    # Older builds had a TTL index here. Remove only the index (documents are never deleted) so startup can't hit IndexOptionsConflict.
    old = (await db.real_spawns.index_information()).get("created_at_1")
    if old and "expireAfterSeconds" in old:
        await db.real_spawns.drop_index("created_at_1")
    await db.real_spawns.create_index("created_at")
    email, pw = os.environ["DEMO_EMAIL"].lower(), os.environ["DEMO_PASSWORD"]
    u = await db.users.find_one({"email": email})
    if not u:
        await upsert_user(email, "DemoWalker", None, "password",
                          {"password_hash": hash_pw(pw), "is_demo_account": True})
    elif not check_pw(pw, u.get("password_hash")):
        await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_pw(pw), "is_demo_account": True}})


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
