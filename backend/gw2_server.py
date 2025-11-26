# ==============================================
# Main Element Count: 7
# Minimum Required: 7
# 1. Imports
# 2. GW2 API Info
# 3. Paths / Directories
# 4. Flask App Initialization
# 5. Helpers / Caching Functions
# 6. Backend Routes
# 7. Main Execution
# ==============================================

import os
import json
import time
import requests
from flask import Flask, jsonify, send_from_directory, render_template
from functools import lru_cache
from datetime import datetime, timedelta
from urllib.parse import quote

# --- GW2 API Info ---
API_KEY = "3CE13BAA-A8E6-DB4A-870A-356A00882F8BB52946F6-EB77-4B4F-9C23-86003DD3723F"
CHARACTER_NAME = "Shoo Of Necro"
SERVER = "Desolation"
BASE_URL = "https://api.guildwars2.com/v2"

# --- Paths ---
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(BASE_DIR, "..", "frontend")
STATIC_DIR = os.path.join(FRONTEND_DIR, "static")
TEMPLATE_DIR = FRONTEND_DIR
DATA_DIR = os.path.join(BASE_DIR, "data")

# --- Flask App ---
app = Flask(__name__, static_folder=STATIC_DIR, template_folder=TEMPLATE_DIR)

# --- Helpers ---
def read_json_file(path):
    if not os.path.exists(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None

# --- GW2 API Rate Limit ---
last_call = 0
def safe_api_get(url):
    global last_call
    now = time.time()
    if now - last_call < 0.2:
        time.sleep(0.2)
    last_call = now

    headers = {"Authorization": f"Bearer {API_KEY}"}
    resp = requests.get(url, headers=headers)
    if resp.status_code != 200:
        print(f"GW2 API error {resp.status_code}: {url}")
        return None
    return resp.json()

# --- Caching ---
@lru_cache(maxsize=512)
def get_categories():
    return safe_api_get(f"{BASE_URL}/achievements/categories?ids=all")

@lru_cache(maxsize=1024)
def get_category(id):
    return safe_api_get(f"{BASE_URL}/achievements/categories/{id}")

@lru_cache(maxsize=2048)
def get_achievement(id):
    return safe_api_get(f"{BASE_URL}/achievements/{id}")

@lru_cache(maxsize=1024)
def get_character_progress():
    """Fetch achievement progression for character"""
    data = safe_api_get(f"{BASE_URL}/characters/{quote(CHARACTER_NAME)}/achievements")
    if isinstance(data, list):
        # Map id -> progress info
        return {entry["id"]: entry for entry in data}
    return {}

# --- Load static category template ---
def load_categories_template():
    tpl = read_json_file(os.path.join(DATA_DIR, "categories_template.json"))
    if not tpl:
        return {}
    mapping = {}
    if isinstance(tpl, list):
        for entry in tpl:
            name = entry.get("name")
            children = entry.get("children", [])
            mapping[name] = [c.get("name") for c in children if isinstance(c, dict) and c.get("name")]
    else:
        mapping = tpl
    return mapping

# --- Backend Routes ---
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/static/<path:filename>")
def static_files(filename):
    return send_from_directory(STATIC_DIR, filename)

@app.route("/data/<path:filename>")
def serve_data(filename):
    return send_from_directory(DATA_DIR, filename)

@app.route("/api/categories")
def api_categories():
    mapping = load_categories_template()
    return jsonify(mapping)

@app.route("/api/achievement/<path:name>")
def api_achievement(name):
    """Return achievements and progression for a level2 category"""
    categories = load_categories_template()
    ach_map = {}
    for level1, level2_list in categories.items():
        for lvl2 in level2_list:
            if lvl2.lower() == name.lower():
                # This is the selected category
                ach_map = load_achievements_for_category(lvl2)
                break

    if not ach_map:
        return jsonify({"error": "Category not found"}), 404

    # Merge progression
    prog_map = get_character_progress()
    achievements_with_progress = []
    for ach in ach_map:
        ach_id = ach.get("id")
        prog = prog_map.get(ach_id, {})
        ach_copy = ach.copy()
        ach_copy["progress"] = prog.get("current", 0) if prog else 0
        ach_copy["done"] = prog.get("done", False) if prog else False
        achievements_with_progress.append(ach_copy)

    return jsonify({
        "name": name,
        "achievements": achievements_with_progress
    })

# --- Utility to load achievements for a given level2 category ---
def load_achievements_for_category(category_name):
    """Load all achievements under a category by name using GW2 API"""
    # Try to find the GW2 category id by name
    categories = get_categories()
    if not categories:
        return []

    target_cat = None
    for cat in categories:
        if cat.get("name", "").lower() == category_name.lower():
            target_cat = get_category(cat["id"])
            break
        # Search subcategories
        for sub_id in cat.get("categories", []):
            sub = get_category(sub_id)
            if sub and sub.get("name", "").lower() == category_name.lower():
                target_cat = sub
                break
        if target_cat:
            break

    if not target_cat:
        return []

    achievements = []
    for ach_id in target_cat.get("achievements", []):
        ach = get_achievement(ach_id)
        if ach:
            achievements.append({
                "id": ach.get("id"),
                "name": ach.get("name"),
                "description": ach.get("description"),
                "requirement": ach.get("requirement"),
                "points": ach.get("point_cap") or ach.get("rewards", [{}])[0].get("value", 0),
                "tiers": ach.get("tiers", [])
            })
    return achievements

# --- Cache timestamp helpers ---
def cache_timestamp_expired(hours=24):
    ts_path = os.path.join(DATA_DIR, "cache_timestamp.json")
    raw = read_json_file(ts_path)
    if not raw or not raw.get("last_update"):
        return True
    try:
        last = datetime.fromisoformat(raw["last_update"])
        return (datetime.utcnow() - last) > timedelta(hours=hours)
    except Exception:
        return True

def update_cache_timestamp():
    ts_path = os.path.join(DATA_DIR, "cache_timestamp.json")
    try:
        with open(ts_path, "w", encoding="utf-8") as f:
            json.dump({"last_update": datetime.utcnow().isoformat()}, f, ensure_ascii=False, indent=2)
    except Exception:
        pass

# --- Main ---
if __name__ == "__main__":
    print("Starting GW2 backend server...")
    os.makedirs(DATA_DIR, exist_ok=True)
    app.run(debug=True, host="127.0.0.1", port=5000)
