"""Static sample data for the StrideQuest demo. Everything here is SAMPLE data."""

MAP_W, MAP_H = 1000, 1400
TILE_W, TILE_H = 250, 280
COLS, ROWS = 4, 5
HQ_POS = {"x": 500, "y": 700}
CLAIM_RADIUS_M = 30
METERS_PER_STEP = 0.75

TERRITORY_NAMES = [
    "Northgate", "Pine Ridge", "Old Mill", "Crow Hill",
    "Lantern Row", "Harbor Fields", "Glasswater", "Ember Park",
    "Stone Quarter", "Willow Bend", "Citadel", "Iron Docks",
    "Moss Garden", "Sunset Plaza", "Copper Yard", "Fox Hollow",
    "South Market", "River Steps", "Quiet Woods", "Beacon Point",
]


def territory_id_at(x: float, y: float) -> str:
    c = min(COLS - 1, max(0, int(x // TILE_W)))
    r = min(ROWS - 1, max(0, int(y // TILE_H)))
    return f"T{r}{c}"


TERRITORIES = []
for r in range(ROWS):
    for c in range(COLS):
        TERRITORIES.append({
            "id": f"T{r}{c}", "name": TERRITORY_NAMES[r * COLS + c], "row": r, "col": c,
            "x": c * TILE_W, "y": r * TILE_H, "w": TILE_W, "h": TILE_H,
        })

HQ_TERRITORY = territory_id_at(HQ_POS["x"], HQ_POS["y"])

# type: crystal | relic | chest | landmark
COLLECTIBLES = [
    {"id": "c1", "name": "Emerald Shard", "type": "crystal", "x": 420, "y": 610, "coins": 30, "xp": 40, "min_level": 1},
    {"id": "c2", "name": "Fountain Relic", "type": "relic", "x": 640, "y": 760, "coins": 45, "xp": 60, "min_level": 1},
    {"id": "c3", "name": "Supply Cache", "type": "chest", "x": 380, "y": 880, "coins": 60, "xp": 50, "min_level": 1},
    {"id": "c4", "name": "Clock Tower", "type": "landmark", "x": 560, "y": 470, "coins": 80, "xp": 90, "min_level": 1},
    {"id": "c5", "name": "River Crystal", "type": "crystal", "x": 820, "y": 640, "coins": 40, "xp": 50, "min_level": 1},
    {"id": "c6", "name": "Mill Gear", "type": "relic", "x": 610, "y": 180, "coins": 70, "xp": 80, "min_level": 2},
    {"id": "c7", "name": "Harbor Chest", "type": "chest", "x": 330, "y": 420, "coins": 65, "xp": 70, "min_level": 1},
    {"id": "c8", "name": "Old Lighthouse", "type": "landmark", "x": 880, "y": 1290, "coins": 120, "xp": 150, "min_level": 4},
    {"id": "c9", "name": "Moss Stone", "type": "crystal", "x": 120, "y": 1000, "coins": 50, "xp": 60, "min_level": 2},
    {"id": "c10", "name": "Market Bell", "type": "relic", "x": 160, "y": 1230, "coins": 75, "xp": 90, "min_level": 3},
    {"id": "c11", "name": "Ridge Cache", "type": "chest", "x": 300, "y": 120, "coins": 90, "xp": 100, "min_level": 3},
    {"id": "c12", "name": "Copper Spire", "type": "landmark", "x": 650, "y": 1060, "coins": 100, "xp": 120, "min_level": 2},
    {"id": "c13", "name": "Fox Den Gem", "type": "crystal", "x": 900, "y": 960, "coins": 55, "xp": 65, "min_level": 1},
    {"id": "c14", "name": "Crow Totem", "type": "relic", "x": 880, "y": 160, "coins": 85, "xp": 110, "min_level": 5},
]
COLLECTIBLES_BY_ID = {c["id"]: c for c in COLLECTIBLES}
for _c in COLLECTIBLES:
    _c["territory_id"] = territory_id_at(_c["x"], _c["y"])

CHALLENGE_TYPES = [
    {"id": "steps_duel", "name": "Step Duel", "metric": "steps", "target": 1500, "duration": 180,
     "icon": "flash", "team": False,
     "description": "First to 1,500 steps wins. Demo matches run for 3 minutes."},
    {"id": "daily_goal", "name": "Daily Goal Race", "metric": "steps", "target": 3000, "duration": 300,
     "icon": "flag", "team": False,
     "description": "Race to a shared walking goal. Demo version: 3,000 steps in 5 minutes."},
    {"id": "consistency", "name": "Weekly Consistency", "metric": "steps", "target": 2500, "duration": 240,
     "icon": "calendar", "team": False,
     "description": "Steady walking beats bursts. Demo compresses a 7-day challenge into 4 minutes."},
    {"id": "discovery", "name": "Discovery Hunt", "metric": "discoveries", "target": 3, "duration": 300,
     "icon": "compass", "team": False,
     "description": "Claim 3 map collectibles before your rival. 5-minute demo."},
    {"id": "team", "name": "Team Trek", "metric": "steps", "target": 4000, "duration": 300,
     "icon": "people", "team": True,
     "description": "You + a sample teammate vs a sample duo. Combined 4,000 steps."},
]
CHALLENGE_BY_ID = {c["id"]: c for c in CHALLENGE_TYPES}

REWARDS = {
    "win": {"coins": 150, "xp": 200},
    "tie": {"coins": 80, "xp": 120},
    "loss": {"coins": 40, "xp": 60},
}
MAX_REWARDED_MATCHES_PER_DAY = 5

# Sample opponents / leaderboard players. All fictional.
SAMPLE_PLAYERS = [
    {"id": "p_nova", "name": "Nova_Runner", "level": 7, "xp": 9100, "weekly_steps": 61200, "wins": 38, "skill": 0.85, "friend": True, "color": "#F472B6"},
    {"id": "p_atlas", "name": "AtlasTrek", "level": 9, "xp": 13900, "weekly_steps": 74500, "wins": 55, "skill": 1.05, "friend": False, "color": "#60A5FA"},
    {"id": "p_juno", "name": "JunoWalks", "level": 4, "xp": 3200, "weekly_steps": 38900, "wins": 12, "skill": 0.6, "friend": True, "color": "#FBBF24"},
    {"id": "p_rook", "name": "RookStrider", "level": 6, "xp": 7400, "weekly_steps": 52300, "wins": 27, "skill": 0.75, "friend": True, "color": "#A78BFA"},
    {"id": "p_kai", "name": "Kai.Paths", "level": 11, "xp": 20500, "weekly_steps": 88100, "wins": 71, "skill": 1.1, "friend": False, "color": "#F87171"},
    {"id": "p_mira", "name": "MiraMiles", "level": 5, "xp": 5100, "weekly_steps": 44700, "wins": 19, "skill": 0.7, "friend": True, "color": "#2DD4BF"},
    {"id": "p_ozzy", "name": "OzzyOnFoot", "level": 3, "xp": 1500, "weekly_steps": 27400, "wins": 6, "skill": 0.55, "friend": False, "color": "#FB923C"},
    {"id": "p_lyra", "name": "LyraLoops", "level": 8, "xp": 11800, "weekly_steps": 69800, "wins": 44, "skill": 0.95, "friend": False, "color": "#38BDF8"},
    {"id": "p_tess", "name": "TessTrails", "level": 2, "xp": 600, "weekly_steps": 19800, "wins": 2, "skill": 0.5, "friend": False, "color": "#C084FC"},
    {"id": "p_bram", "name": "BramBoots", "level": 10, "xp": 16900, "weekly_steps": 80300, "wins": 63, "skill": 1.0, "friend": True, "color": "#4ADE80"},
]
PLAYER_BY_ID = {p["id"]: p for p in SAMPLE_PLAYERS}
TEAMMATE_ID = "p_mira"

SHOP_CATEGORIES = [
    {"id": "virtual", "name": "Game Items"},
    {"id": "accessories", "name": "Fitness Gear"},
    {"id": "clothing", "name": "Sports Clothing"},
    {"id": "nutrition", "name": "Nutrition"},
    {"id": "gym", "name": "Gym & Discounts"},
    {"id": "giftcards", "name": "Gift Cards"},
]

IMG = {
    "watch": "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=600&q=70",
    "protein": "https://images.unsplash.com/photo-1593095948071-474c5cc2989d?w=600&q=70",
    "gift": "https://images.unsplash.com/photo-1513201099705-a9746e1e201f?w=600&q=70",
    "shoes": "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=70",
    "tee": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600&q=70",
    "gym": "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&q=70",
    "bottle": "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=600&q=70",
}

SHOP_ITEMS = [
    # Virtual items (fully functional in-game)
    {"id": "v_frame_neon", "category": "virtual", "name": "Neon Avatar Frame", "cost": 300, "min_level": 1, "kind": "frame", "frame_color": "#34D399", "icon": "aperture", "stock": None, "requirements": "Cosmetic. Equip it from Profile."},
    {"id": "v_frame_gold", "category": "virtual", "name": "Gold Crest Frame", "cost": 900, "min_level": 3, "kind": "frame", "frame_color": "#FBBF24", "icon": "trophy", "stock": None, "requirements": "Cosmetic. Requires level 3."},
    {"id": "v_frame_ion", "category": "virtual", "name": "Ion Pulse Frame", "cost": 600, "min_level": 2, "kind": "frame", "frame_color": "#60A5FA", "icon": "pulse", "stock": None, "requirements": "Cosmetic. Requires level 2."},
    {"id": "v_badge_pathfinder", "category": "virtual", "name": "Pathfinder Badge", "cost": 200, "min_level": 1, "kind": "badge", "icon": "ribbon", "stock": None, "requirements": "Collectible badge for your profile."},
    {"id": "v_badge_vanguard", "category": "virtual", "name": "Vanguard Badge", "cost": 500, "min_level": 2, "kind": "badge", "icon": "shield", "stock": None, "requirements": "Collectible badge. Requires level 2."},
    # Real-world DEMO items (mock redemption only)
    {"id": "r_band", "category": "accessories", "name": "Fitness Band (Demo)", "cost": 5000, "min_level": 5, "kind": "real", "image": IMG["watch"], "stock": 20, "requirements": "Level 5+. Mock voucher only.", "requires_verified": False},
    {"id": "r_bottle", "category": "accessories", "name": "Steel Water Bottle (Demo)", "cost": 900, "min_level": 1, "kind": "real", "image": IMG["bottle"], "stock": 50, "requirements": "Mock voucher only.", "requires_verified": False},
    {"id": "r_tee", "category": "clothing", "name": "Running Tee (Demo)", "cost": 1500, "min_level": 2, "kind": "real", "image": IMG["tee"], "stock": 30, "requirements": "Level 2+. Mock voucher only.", "requires_verified": False},
    {"id": "r_shoes", "category": "clothing", "name": "Trail Shoes 20% Off (Demo)", "cost": 2500, "min_level": 3, "kind": "real", "image": IMG["shoes"], "stock": 15, "requirements": "Level 3+. Mock discount code.", "requires_verified": False},
    {"id": "r_protein", "category": "nutrition", "name": "Protein Sampler (Demo)", "cost": 1200, "min_level": 2, "kind": "real", "image": IMG["protein"], "stock": 40, "requirements": "Level 2+. Adults only in production.", "requires_verified": False},
    {"id": "r_gym_week", "category": "gym", "name": "1-Week Gym Pass (Demo)", "cost": 3000, "min_level": 4, "kind": "real", "image": IMG["gym"], "stock": 10, "requirements": "Level 4+. Needs a partner gym in production.", "requires_verified": False},
    {"id": "r_gym_disc", "category": "gym", "name": "15% Gym Membership (Demo)", "cost": 1800, "min_level": 3, "kind": "real", "image": IMG["gym"], "stock": 25, "requirements": "Level 3+. Mock discount code.", "requires_verified": False},
    {"id": "r_gift10", "category": "giftcards", "name": "$10 Gift Card", "cost": 8000, "min_level": 8, "kind": "real", "image": IMG["gift"], "stock": 0, "requirements": "Unavailable: requires verified (non-demo) activity and a real supplier.", "requires_verified": True},
]
SHOP_BY_ID = {i["id"]: i for i in SHOP_ITEMS}

HQ_MODULES = {
    "command": {"name": "Command Center", "base_cost": 200, "max": 10},
    "walls": {"name": "Defense Walls", "base_cost": 150, "max": 10},
    "mine": {"name": "Coin Mine", "base_cost": 120, "max": 10},
}
TERRITORY_MAX_LEVEL = 5
HQ_STORAGE_HOURS = 8

DAILY_QUESTS = [
    {"id": "q_walk", "name": "Walk 3,000 steps", "metric": "steps_today", "target": 3000, "coins": 50, "xp": 50},
    {"id": "q_collect", "name": "Claim 2 collectibles", "metric": "claims_today", "target": 2, "coins": 60, "xp": 60},
    {"id": "q_match", "name": "Finish 1 challenge", "metric": "matches_today", "target": 1, "coins": 80, "xp": 100},
]

BADGES = [
    {"id": "b_first_steps", "name": "First Steps", "icon": "footsteps", "desc": "Log 1,000 steps"},
    {"id": "b_explorer", "name": "Explorer", "icon": "compass", "desc": "Claim 5 collectibles"},
    {"id": "b_champion", "name": "Champion", "icon": "trophy", "desc": "Win a challenge"},
    {"id": "b_landlord", "name": "Landlord", "icon": "flag", "desc": "Own 3 territories"},
    {"id": "b_builder", "name": "Builder", "icon": "construct", "desc": "Command Center level 3"},
    {"id": "b_shopper", "name": "Collector", "icon": "bag-handle", "desc": "Redeem a shop item"},
]

DEMO_STEP_MAX_PER_ACTION = 1000
DEMO_STEP_DAILY_CAP = 20000
DEMO_STEP_COOLDOWN_S = 1.5
XP_PER_STEPS = 50  # 1 XP per 50 steps
