"""Verified Firebase identities and durable, server-owned player statistics."""
import json
from pathlib import Path
from fastapi import HTTPException
import firebase_admin
from firebase_admin import auth

STATS = {"gamesPlayed": 0, "wins": 0, "propertiesBought": 0, "rentCollected": 0, "turnsPlayed": 0}
_db = None
_path = Path(__file__).parent / "data" / "profiles.json"

def configure(db):
    global _db
    _db = db

def verify(token):
    if not token:
        return None
    try:
        if not firebase_admin._apps:
            firebase_admin.initialize_app(options={"projectId": "monopoly24"})
        return auth.verify_id_token(token, check_revoked=False)["uid"]
    except Exception:
        raise HTTPException(status_code=401, detail="Please sign in again to restore your account.")

def request_uid(request):
    header = request.headers.get("Authorization", "")
    return verify(header[7:]) if header.startswith("Bearer ") else None

def profile(uid):
    if _db is not None:
        stored = _db.collection("monopoly_profiles").document(uid).get().to_dict() or {}
    else:
        saved = json.loads(_path.read_text(encoding="utf-8")) if _path.exists() else {}
        stored = saved.get(uid, {})
    stats = {key: stored.get(key, default) for key, default in STATS.items()}
    stats["rentCollected"] = stats["rentCollected"] * 10 + stored.get("rentCollectedScaled", 0)
    return stats

def increment(uid, **changes):
    if not uid:
        return
    if "rentCollected" in changes:
        changes["rentCollectedScaled"] = changes.pop("rentCollected")
    if _db is not None:
        from google.cloud import firestore
        _db.collection("monopoly_profiles").document(uid).set({key: firestore.Increment(amount) for key, amount in changes.items()}, merge=True)
    else:
        saved = json.loads(_path.read_text(encoding="utf-8")) if _path.exists() else {}
        stats = {**STATS, **saved.get(uid, {})}
        for key, amount in changes.items():
            stats[key] = stats.get(key, 0) + amount
        saved[uid] = stats
        _path.parent.mkdir(exist_ok=True)
        _path.write_text(json.dumps(saved), encoding="utf-8")
