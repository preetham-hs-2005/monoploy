from __future__ import annotations

import asyncio
import time
from copy import deepcopy
from contextlib import asynccontextmanager
import json
import logging
import os
import secrets
import uuid
import random
import re
import string
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from google.api_core.exceptions import GoogleAPIError
from pydantic import BaseModel, Field

if __package__:
    from .boards import THEMES, make_board
    from . import accounts
else:
    from boards import THEMES, make_board
    import accounts

ROOT = Path(__file__).parent
DATA_DIR = ROOT / "data"
DATA_FILE = DATA_DIR / "rooms.json"
DATA_DIR.mkdir(exist_ok=True)
db = None
ROOMS_COLLECTION = "monopoly_rooms"
logger = logging.getLogger(__name__)
if os.getenv("ROOM_STORAGE") == "firestore":
    from google.cloud import firestore
    db = firestore.Client()

accounts.configure(db)
ECONOMY_SCALE = 10
DEFAULT_STARTING_CASH = 15_000
GO_SALARY = 2_000
JAIL_BAIL = 500
AUCTION_BID_INCREMENT = 10
LOBBY_IDLE_SECONDS = 60 * 60
CLOSED_ROOM_SECONDS = 24 * 60 * 60
DEBT_RECONNECT_SECONDS = 120
LOBBY_REMOVE_ACTIONS = ("remove_player", "remove_lobby_player")
PAWN_COLORS = ["#db4771", "#357ce0", "#e5a524", "#8653ca", "#159d82", "#ed793e", "#29bed0", "#8794a7"]

COLORS = {
    "brown": "#9c6949", "light-blue": "#7dc9df", "pink": "#d77ba7", "orange": "#ed963e",
    "red": "#dc5960", "yellow": "#eacb52", "green": "#68a778", "dark-blue": "#5377ac",
}
GROUPS: dict[str, list[int]] = {
    "brown": [1, 3], "light-blue": [6, 8, 9], "pink": [11, 13, 14], "orange": [16, 18, 19],
    "red": [21, 23, 24], "yellow": [26, 27, 29], "green": [31, 32, 34], "dark-blue": [37, 39],
}
PROPERTY_INFO: dict[int, tuple[str, int, list[int], int]] = {}
BOARD: list[dict[str, Any]] = [
    {"name": "GO", "type": "go", "icon": "↗"},
    {"name": "McDonald’s", "type": "company", "group": "brown", "price": 600, "color": COLORS["brown"]},
    {"name": "Community Chest", "type": "chest", "icon": "▣"},
    {"name": "Starbucks", "type": "company", "group": "brown", "price": 600, "color": COLORS["brown"]},
    {"name": "Income Tax", "type": "tax", "amount": 2000, "icon": "▤"},
    {"name": "DHL", "type": "railroad", "price": 2000, "icon": "D"},
    {"name": "Zara", "type": "company", "group": "light-blue", "price": 1000, "color": COLORS["light-blue"]},
    {"name": "Chance", "type": "chance", "icon": "✦"},
    {"name": "Adidas", "type": "company", "group": "light-blue", "price": 1000, "color": COLORS["light-blue"]},
    {"name": "Nike", "type": "company", "group": "light-blue", "price": 1200, "color": COLORS["light-blue"]},
    {"name": "Jail / Just Visiting", "type": "jail", "icon": "⌂"},
    {"name": "Spotify", "type": "company", "group": "pink", "price": 1400, "color": COLORS["pink"]},
    {"name": "AT&T", "type": "utility", "price": 1500, "icon": "◉"},
    {"name": "Netflix", "type": "company", "group": "pink", "price": 1400, "color": COLORS["pink"]},
    {"name": "Disney", "type": "company", "group": "pink", "price": 1600, "color": COLORS["pink"]},
    {"name": "FedEx", "type": "railroad", "price": 2000, "icon": "F"},
    {"name": "Toyota", "type": "company", "group": "orange", "price": 1800, "color": COLORS["orange"]},
    {"name": "Community Chest", "type": "chest", "icon": "▣"},
    {"name": "BMW", "type": "company", "group": "orange", "price": 1800, "color": COLORS["orange"]},
    {"name": "Tesla", "type": "company", "group": "orange", "price": 2000, "color": COLORS["orange"]},
    {"name": "Free Parking", "type": "parking", "icon": "P"},
    {"name": "eBay", "type": "company", "group": "red", "price": 2200, "color": COLORS["red"]},
    {"name": "Chance", "type": "chance", "icon": "✦"},
    {"name": "Shopify", "type": "company", "group": "red", "price": 2200, "color": COLORS["red"]},
    {"name": "Amazon", "type": "company", "group": "red", "price": 2400, "color": COLORS["red"]},
    {"name": "UPS", "type": "railroad", "price": 2000, "icon": "U"},
    {"name": "Samsung", "type": "company", "group": "yellow", "price": 2600, "color": COLORS["yellow"]},
    {"name": "Apple", "type": "company", "group": "yellow", "price": 2600, "color": COLORS["yellow"]},
    {"name": "Vodafone", "type": "utility", "price": 1500, "icon": "V"},
    {"name": "Microsoft", "type": "company", "group": "yellow", "price": 2800, "color": COLORS["yellow"]},
    {"name": "Go To Jail", "type": "go-to-jail", "icon": "↘"},
    {"name": "Anthropic", "type": "company", "group": "green", "price": 3000, "color": COLORS["green"]},
    {"name": "Meta", "type": "company", "group": "green", "price": 3000, "color": COLORS["green"]},
    {"name": "Community Chest", "type": "chest", "icon": "▣"},
    {"name": "OpenAI", "type": "company", "group": "green", "price": 3200, "color": COLORS["green"]},
    {"name": "Cathay Cargo", "type": "railroad", "price": 2000, "icon": "C"},
    {"name": "Chance", "type": "chance", "icon": "✦"},
    {"name": "AMD", "type": "company", "group": "dark-blue", "price": 3500, "color": COLORS["dark-blue"]},
    {"name": "Luxury Tax", "type": "tax", "amount": 1000, "icon": "▤"},
    {"name": "NVIDIA", "type": "company", "group": "dark-blue", "price": 4000, "color": COLORS["dark-blue"]},
]
RENTS = {
    "brown": [20, 100, 300, 900, 1600, 2500], "light-blue": [60, 300, 900, 2700, 4000, 5500],
    "pink": [100, 500, 1500, 4500, 6250, 7500], "orange": [140, 700, 2000, 5500, 7500, 9500],
    "red": [180, 900, 2500, 7000, 8750, 10500], "yellow": [220, 1100, 3300, 8000, 9750, 11500],
    "green": [260, 1300, 3900, 9000, 11000, 12750], "dark-blue": [500, 2000, 6000, 14000, 17000, 20000],
}
for group, positions in GROUPS.items():
    for position in positions:
        PROPERTY_INFO[position] = (group, BOARD[position]["price"], RENTS[group], {"brown": 500, "light-blue": 500, "pink": 1000, "orange": 1000, "red": 1500, "yellow": 1500, "green": 2000, "dark-blue": 2000}[group])

TOKENS = ["🚀", "🦊", "🐸", "🐙", "🦄", "🐼", "🐝", "🦖"]
CHANCE = [
    ("Advance to GO. Collect $2,000.", "go"), ("Advance to NVIDIA.", "advance:39"), ("Advance to Starbucks.", "advance:3"),
    ("Bank pays you a dividend of $500.", 500), ("Go back three spaces.", "back:3"), ("Go directly to Jail.", "jail"),
    ("Pay each player $500.", "pay_each"), ("Get out of Jail free.", "get_out"), ("Speeding fine. Pay $150.", "fee:150"),
]
CHEST = [
    ("Advance to GO. Collect $2,000.", "go"), ("Bank error in your favor. Collect $2,000.", 2000),
    ("Doctor’s fee. Pay $500.", -500), ("From sale of stock, collect $500.", 500),
    ("Go directly to Jail.", "jail"), ("Holiday fund matures. Collect $1,000.", 1000),
    ("Pay school fees of $500.", -500), ("You inherit $1,000.", 1000),
]

def money(value: int) -> str:
    return f"${value:,}"


def scale_saved_room(room: dict[str, Any]) -> None:
    if room.get("_economyScale") == ECONOMY_SCALE:
        return

    def scale_fields(record, *keys):
        for key in keys:
            if record and key in record and record[key] is not None:
                record[key] *= ECONOMY_SCALE

    def scale_message(message):
        return re.sub(r"\$\d+(?:,\d{3})*", lambda match: money(int(match[0][1:].replace(",", "")) * ECONOMY_SCALE), message)

    for state in (room, room.get("_beforeRoll")):
        if state is None:
            continue
        scale_fields(state.get("settings"), "startingCash")
        scale_fields(state.get("auction"), "openingBid", "highBid")
        scale_fields(state.get("debt"), "amount")
        scale_fields(state.get("lastEvent"), "amount")
        for player in state.get("players", []):
            scale_fields(player, "cash")
        for space in state.get("board", []):
            scale_fields(space, "price", "amount")
        for deal in [state.get("pendingTrade"), *state.get("deals", [])]:
            scale_fields(deal, "offerCash", "requestCash")
        if card := state.get("pendingCard"):
            card["description"] = scale_message(card["description"])
        if "log" in state:
            state["log"] = [scale_message(message) for message in state["log"]]
        if state.get("lastAction"):
            state["lastAction"] = scale_message(state["lastAction"])

    if effect := room.get("_cardEffect"):
        value = effect["value"]
        if isinstance(value, int):
            effect["value"] = value * ECONOMY_SCALE
        elif value.startswith("fee:"):
            effect["value"] = f"fee:{int(value[4:]) * ECONOMY_SCALE}"
    room["_economyScale"] = ECONOMY_SCALE


def load_rooms() -> dict[str, dict[str, Any]]:
    if db is not None:
        saved = {doc.id: doc.to_dict() for doc in db.collection(ROOMS_COLLECTION).stream()}
    else:
        try:
            saved = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return {}

    now = time.time()
    for room in saved.values():
        scale_saved_room(room)
        room.setdefault("_lobbyActiveAt", now)
        if room["status"] == "playing":
            room.setdefault("_abandonedAt", now)
            room.setdefault("_clockPausedAt", now)
        elif room["status"] == "finished":
            room.setdefault("_finishedAt", now)
        owned = room.get("owned", {})
        room["buildings"] = {position: level for position, level in room.get("buildings", {}).items() if position in owned}
        room["mortgaged"] = [position for position in room.get("mortgaged", []) if str(position) in owned]
        board = room.get("board", [])
        for position, old_name in ((32, "Google DeepMind"), (35, "Maersk"), (35, "Uber"), (35, "DTDC")):
            if position < len(board) and board[position]["name"] == old_name:
                board[position]["name"] = BOARD[position]["name"]
                if "icon" in BOARD[position]:
                    board[position]["icon"] = BOARD[position]["icon"]
        for index, player in enumerate(room.get("players", [])):
            player["connected"] = False
            player.setdefault("color", PAWN_COLORS[index % len(PAWN_COLORS)])
            if db is None:
                player["properties"] = [int(position) for position, owner in room.get("owned", {}).items() if owner == player["id"]]
    return saved

rooms: dict[str, dict[str, Any]] = load_rooms()
connections: dict[str, set[WebSocket]] = {}
connection_players: dict[WebSocket, str] = {}
lock = asyncio.Lock()
@asynccontextmanager
async def lifespan(app):
    for room in rooms.values():
        if room["phase"] == "auction" and (auction := room.get("auction")):
            if "id" not in auction:
                auction["id"] = str(uuid.uuid4())
            if "deadline" not in auction:
                room["currentPlayerId"] = room.pop("auctionOwner", None) or room["currentPlayerId"]
                auction["bidders"] = [p["id"] for p in alive(room)]
                refresh_auction_clock(auction, time.time())
            auction["openingBid"] = room["board"][auction["space"]]["price"]
            leader = player_by_id(room, auction["highBidder"])
            if leader and auction["highBid"] < auction["openingBid"]:
                auction.update(highBid=0, highBidder=None, bidders=[p["id"] for p in alive(room)])
            elif not leader or leader["cash"] < auction["highBid"]:
                auction.update(highBid=0, highBidder=None)
            auction.setdefault("duration", AUCTION_SECONDS)
            room["turnDeadline"] = None
            room.setdefault("_clockPausedAt", time.time())
    task = asyncio.create_task(room_clock())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

app = FastAPI(title="Monopoly World Tour API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "https://monopoly24.web.app", "https://monopoly24.firebaseapp.com"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.middleware("http")
async def no_cached_game_state(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response

class CreateRoom(BaseModel):
    playerId: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=18)
    seatKey: str = Field(min_length=20, max_length=100)
    theme: str = Field(default="companies", pattern="^(companies|f1|places)$")

class JoinRoom(CreateRoom):
    pass

def save_rooms(codes: set[str]) -> None:
    if db is not None:
        collection = db.collection(ROOMS_COLLECTION)
        for code in codes:
            collection.document(code).set(rooms[code])
        return
    DATA_DIR.mkdir(exist_ok=True)
    temp = DATA_FILE.with_suffix(".tmp")
    temp.write_text(json.dumps(rooms, ensure_ascii=False, indent=2), encoding="utf-8")
    temp.replace(DATA_FILE)

async def persist_rooms(codes: set[str]) -> None:
    if db is None:
        save_rooms(codes)
    else:
        await asyncio.to_thread(save_rooms, codes)

def safe_room(code: str) -> dict[str, Any]:
    room = rooms.get(code.upper())
    if not room or room_has_expired(room, time.time()):
        raise HTTPException(status_code=404, detail="That table could not be found.")
    return room


def room_has_expired(room: dict[str, Any], now: float) -> bool:
    if room["status"] == "lobby":
        return now - room["_lobbyActiveAt"] >= LOBBY_IDLE_SECONDS
    if room["status"] == "playing":
        if any(player.get("connected") for player in alive(room)):
            return False
        idle_since = room.get("_abandonedAt")
    else:
        idle_since = room.get("_finishedAt")
    return idle_since is not None and now - idle_since >= CLOSED_ROOM_SECONDS


def expire_rooms(now: float) -> list[str]:
    expired = {code: room for code, room in rooms.items() if room_has_expired(room, now)}
    if db is not None:
        for code in list(expired):
            try:
                db.collection(ROOMS_COLLECTION).document(code).delete()
            except Exception:
                logger.exception("Could not delete expired room %s", code)
                expired.pop(code)
                continue
            rooms.pop(code)
    elif expired:
        for code in expired:
            rooms.pop(code)
        try:
            save_rooms(set())
        except OSError:
            rooms.update(expired)
            raise
    return list(expired)

def add_log(room: dict[str, Any], message: str, trade_id: str | None = None, *, player_ids: tuple[str, ...] = ()) -> None:
    player_ids_log = room.setdefault("logPlayerIds", [{"ids": []} for _ in room["log"]])
    room["logPlayerIds"] = (player_ids_log + [{"ids": list(player_ids)}])[-40:]
    if trade_id or "logTradeIds" in room:
        trade_ids = room.setdefault("logTradeIds", [None] * len(room["log"]))
        room["logTradeIds"] = (trade_ids + [trade_id])[-40:]
    room["log"].append(message)
    room["log"] = room["log"][-40:]
    room["lastAction"] = message

async def broadcast(code: str) -> None:
    room = rooms.get(code)
    if not room:
        return
    stale = []
    for socket in tuple(connections.get(code, ())):
        if socket not in connection_players:
            continue
        try:
            await socket.send_text(json.dumps({"type": "state", "room": public_room(room, connection_players.get(socket))}, ensure_ascii=False))
        except Exception:
            stale.append(socket)
    for socket in stale:
        connections.get(code, set()).discard(socket)


def detach_room_sockets(code: str, player_id: str | None = None) -> list[WebSocket]:
    room_sockets = connections.get(code, set())
    removed = [socket for socket in room_sockets if player_id is None or connection_players.get(socket) == player_id]
    for socket in removed:
        room_sockets.discard(socket)
        connection_players.pop(socket, None)
    if not room_sockets:
        connections.pop(code, None)
    return removed

def alive(room: dict[str, Any]) -> list[dict[str, Any]]:
    return [p for p in room["players"] if not p.get("bankrupt")]

def public_room(room: dict[str, Any], viewer_id=None) -> dict[str, Any]:
    result = {key: value for key, value in room.items() if not key.startswith("_")}
    if time.time() < room.get("_revealAt", 0):
        before = room["_beforeRoll"]
        for key in ("log", "logTradeIds", "logPlayerIds", "lastAction", "owned", "deedSales", "buildings", "mortgaged"):
            result[key] = before.get(key)
        result["phase"] = "moving"
        result["lastActionPlayerId"] = room["lastEvent"]["playerId"]
        # A revealed card already tells everyone where the token is headed.
        if room["lastEvent"]["kind"] != "card_move":
            result["lastAction"] = f"{player_by_id(room, result['lastActionPlayerId'])['name']} is moving…"
        result["pendingSpace"] = None
        result["pendingCard"] = None
        result["debt"] = None
        result["revealAt"] = room["_revealAt"]
        before_players = {p["id"]: p for p in before["players"]}
        visible_players = []
        for player in room["players"]:
            previous = before_players.get(player["id"], player)
            visible_players.append({
                **player, "cash": previous["cash"],
                "jailed": previous.get("jailed", False), "jailTurns": previous.get("jailTurns", 0),
            })
        result["players"] = visible_players
    result["board"] = [
        {**space, "rents": PROPERTY_INFO[index][2], "buildCost": PROPERTY_INFO[index][3]}
        if index in PROPERTY_INFO else space
        for index, space in enumerate(room["board"])
    ]
    # A one-point roll returns the amount charged per dice point for utilities.
    result["rentQuotes"] = {
        position: rent_for(result, int(position), 1) for position in result.get("owned", {})
    }
    result["builtGroupsThisTurn"] = [
        group for group, turn in room.get("_lastBuildTurns", {}).items() if turn == room["turn"]
    ]

    def visible_trade(trade):
        if trade.get("shared", True) or viewer_id in (trade["fromId"], trade["toId"]):
            return trade
        return {**{key: trade[key] for key in ("id", "fromId", "toId", "status") if key in trade}, "private": True}

    trade = room.get("pendingTrade")
    result["pendingTrade"] = visible_trade(trade) if trade else None
    result["deals"] = [visible_trade(deal) for deal in room.get("deals", [])]
    return result

def player_by_id(room: dict[str, Any], player_id: str) -> dict[str, Any] | None:
    return next((p for p in room["players"] if p["id"] == player_id), None)

def next_alive(room: dict[str, Any], player_id: str) -> dict[str, Any] | None:
    players = room["players"]
    start = next((i for i, p in enumerate(players) if p["id"] == player_id), -1)
    for offset in range(1, len(players) + 1):
        p = players[(start + offset) % len(players)]
        if not p.get("bankrupt"):
            return p
    return None

def finish_if_one_left(room: dict[str, Any]) -> None:
    remaining = alive(room)
    if len(remaining) <= 1:
        room["status"] = "finished"
        room.setdefault("_finishedAt", time.time())
        if not room.get("_statsFinished"):
            if remaining:
                accounts.increment(room.get("_seatAccounts", {}).get(remaining[0]["id"]), wins=1)
            room["_statsFinished"] = True
        room["phase"] = "done"
        if remaining:
            add_log(room, f"{remaining[0]['name']} wins the World Tour!", player_ids=(remaining[0]["id"],))

def send_to_jail(room: dict[str, Any], player: dict[str, Any], reason: str) -> None:
    player["position"] = 10
    player["jailed"] = True
    player["jailTurns"] = 0
    room["extraRoll"] = False
    room["phase"] = "end"
    add_log(room, f"{player['name']} is sent to Jail — {reason}.", player_ids=(player["id"],))

def rent_for(room: dict[str, Any], position: int, dice_total: int) -> int:
    space = room['board'][position]
    owner = room["owned"].get(str(position))
    landlord = player_by_id(room, owner) if owner else None
    if not landlord or landlord.get("bankrupt") or landlord.get("jailed") or position in room.get("mortgaged", []):
        return 0
    if position in PROPERTY_INFO:
        group, _, rents, _ = PROPERTY_INFO[position]
        if room.get("buildings", {}).get(str(position), 0):
            level = room["buildings"][str(position)]
            return rents[min(level, 5)]
        owns_set = all(room["owned"].get(str(p)) == owner for p in GROUPS[group])
        return rents[0] * 2 if owns_set else rents[0]
    if space["type"] == "railroad":
        count = sum(1 for i, s in enumerate(room['board']) if s["type"] == "railroad" and room["owned"].get(str(i)) == owner)
        return 250 * (2 ** max(count - 1, 0))
    if space["type"] == "utility":
        count = sum(1 for i, s in enumerate(room['board']) if s["type"] == "utility" and room["owned"].get(str(i)) == owner)
        return dice_total * (100 if count == 2 else 40)
    return 0

def transfer_or_bankrupt(room: dict[str, Any], payer: dict[str, Any], amount: int, creditor: dict[str, Any] | None, why: str) -> None:
    if amount <= 0:
        return
    involved = (payer["id"], creditor["id"]) if creditor else (payer["id"],)
    if payer["cash"] < amount:
        room["debt"] = {"payerId": payer["id"], "creditorId": creditor["id"] if creditor else None, "amount": amount, "reason": why}
        room["phase"] = "debt"
        add_log(room, f"{payer['name']} owes {money(amount)} {why}. Raise cash or declare bankruptcy.", player_ids=involved)
        return
    payer["cash"] -= amount
    if creditor:
        creditor["cash"] += amount
        if why.startswith("in rent to "): accounts.increment(room.get("_seatAccounts", {}).get(creditor["id"]), rentCollected=amount)
    add_log(room, f"{payer['name']} pays {money(amount)} {why}.", player_ids=involved)

def land_on(room: dict[str, Any], player: dict[str, Any], dice_total: int) -> None:
    position = player["position"]
    space = room['board'][position]
    room["phase"] = "end"
    if space["type"] in ("company", "railroad", "utility"):
        owner_id = room["owned"].get(str(position))
        if owner_id is None:
            room["phase"] = "buy"
            room["pendingSpace"] = position
            price = space["price"]
            add_log(room, f"{player['name']} landed on {space['name']} (#{position}) — {money(price)}.", player_ids=(player["id"],))
        elif owner_id != player["id"]:
            owner = player_by_id(room, owner_id)
            if owner and not owner.get("bankrupt"):
                rent = rent_for(room, position, dice_total)
                if rent:
                    transfer_or_bankrupt(room, player, rent, owner, f"in rent to {owner['name']}")
                elif owner.get("jailed") and position not in room.get("mortgaged", []):
                    add_log(room, f"{player['name']} landed on {space['name']}. No rent while {owner['name']} is in Jail.",
                            player_ids=(player["id"], owner["id"]))
        else:
            add_log(room, f"{player['name']} landed on their own {space['name']}.", player_ids=(player["id"],))
    elif space["type"] == "tax":
        transfer_or_bankrupt(room, player, space["amount"], None, f"for {space['name']}")
    elif space["type"] == "go-to-jail":
        send_to_jail(room, player, "a board space")
    elif space["type"] in ("chance", "chest"):
        draw_board_card(room, player, position, space["type"], dice_total)
    elif space["type"] == "parking":
        add_log(room, f"{player['name']} took a breather at Free Parking.", player_ids=(player["id"],))
    elif space["type"] == "jail":
        add_log(room, f"{player['name']} is just visiting Jail.", player_ids=(player["id"],))
    elif space["type"] == "go":
        add_log(room, f"{player['name']} landed on GO.", player_ids=(player["id"],))

CARD_RETURN_SECONDS = .48
TOKEN_STEP_SECONDS = .32
ROLL_MOVEMENT_LEAD_SECONDS = 2.02
CARD_MOVEMENT_LEAD_SECONDS = .25
CARD_STEP_SECONDS = .50
LONG_CARD_STEP_SECONDS = .36

def pay_card_recipients(room, player):
    recipients = room["_cardPaymentRecipients"]
    while recipients:
        other = player_by_id(room, recipients.pop(0))
        if other and not other.get("bankrupt"):
            transfer_or_bankrupt(room, player, 500, other, f"to {other['name']} by card")
            if room.get("debt"):
                break
    if not recipients:
        room.pop("_cardPaymentRecipients")


def start_follow_up_movement(room, player, before, kind, path, now, *, teleport=False):
    step_seconds = LONG_CARD_STEP_SECONDS if len(path) > 12 else CARD_STEP_SECONDS
    duration = CARD_MOVEMENT_LEAD_SECONDS + len(path) * step_seconds + .2
    destination = player["position"]
    room["lastEvent"] = {
        "id": str(uuid.uuid4()), "kind": kind, "playerId": player["id"],
        "from": player_by_id(before, player["id"])["position"], "to": destination, "space": destination,
        "path": path, "teleport": teleport, "startedAt": now, "movementAt": now + CARD_MOVEMENT_LEAD_SECONDS,
        "stepSeconds": step_seconds, "revealAt": now + duration,
    }
    room["_beforeRoll"] = before
    room["_revealAt"] = now + duration
    if room["phase"] == "card":
        room["pendingCard"]["deadline"] = board_card_deadline(room, room["_revealAt"])
    reset_deadline(room, duration)


def leave_jail_after_roll(room, player, dice_total):
    player.update(jailed=False, jailTurns=0, position=10 + dice_total)
    land_on(room, player, dice_total)


def board_card_deadline(room, revealed_at):
    seconds = room.get("settings", {}).get("turnSeconds", 0)
    return revealed_at + seconds if seconds else None


def snapshot_room(room):
    return deepcopy({key: value for key, value in room.items() if not key.startswith("_")})

def draw_board_card(room, player, position, deck, dice_total):
    message, value = random.choice(CHANCE if deck == "chance" else CHEST)
    if isinstance(value, str) and value.startswith("advance:"):
        message = f"Advance to {room['board'][int(value.split(':')[1])]['name']}."
    room["pendingCard"] = {
        "id": str(uuid.uuid4()), "deck": deck, "playerId": player["id"], "space": position,
        "description": message, "deadline": board_card_deadline(room, time.time()),
    }
    room["_cardEffect"] = {"value": value, "diceTotal": dice_total}
    room["phase"] = "card"
    room["turnDeadline"] = None
    instruction = message
    if isinstance(value, str) and value.startswith("back:"):
        destination = (position - int(value.split(":")[1])) % len(room["board"])
        instruction = f"{message.rstrip('.')} to {room['board'][destination]['name']}."
    add_log(room, f"{player['name']} drew {room['board'][position]['name']} — {instruction}", player_ids=(player["id"],))

def resolve_board_card(room, now):
    before = snapshot_room(room)
    card = room.pop("pendingCard")
    effect = room.pop("_cardEffect")
    player = player_by_id(room, card["playerId"])
    value = effect["value"]
    old_position = player["position"]
    path = []
    room["phase"] = "end"

    if value == "go" or (isinstance(value, str) and value.startswith("advance:")):
        destination = 0 if value == "go" else int(value.split(":")[1])
        if value == "go" or destination < old_position:
            player["cash"] += GO_SALARY
            add_log(room, f"{player['name']} collected {money(GO_SALARY)} for GO.", player_ids=(player["id"],))
        path = [(old_position + step) % 40 for step in range(1, (destination - old_position) % 40 + 1)]
        player["position"] = destination
        land_on(room, player, effect["diceTotal"])
    elif isinstance(value, str) and value.startswith("back:"):
        path = [(old_position - step) % 40 for step in range(1, int(value.split(":")[1]) + 1)]
        player["position"] = path[-1]
        land_on(room, player, effect["diceTotal"])
    elif isinstance(value, str) and value.startswith("fee:"):
        transfer_or_bankrupt(room, player, int(value.split(":")[1]), None, "by card")
    elif value == "jail":
        send_to_jail(room, player, "a card")
        path = [10] if old_position != 10 else []
    elif value == "get_out":
        player["getOutCards"] = player.get("getOutCards", 0) + 1
    elif value == "pay_each":
        room["_cardPaymentRecipients"] = [other["id"] for other in alive(room) if other["id"] != player["id"]]
        pay_card_recipients(room, player)
    elif isinstance(value, int):
        if value < 0:
            transfer_or_bankrupt(room, player, -value, None, "by card")
        else:
            player["cash"] += value
            add_log(room, f"{player['name']} collected {money(value)} by card.", player_ids=(player["id"],))

    if path:
        start_follow_up_movement(room, player, before, "card_move", path, now, teleport=value == "jail")
    else:
        room["lastEvent"] = {
            "id": str(uuid.uuid4()), "kind": "card_resolved", "playerId": player["id"],
            "from": old_position, "to": player["position"], "path": [],
            "space": player["position"], "teleport": value == "jail",
        }
        reset_deadline(room)
        advance_completed_turn(room)

def tick_board_card(room, now):
    card = room["pendingCard"]
    if card.get("closingAt") is not None:
        if now >= card["closingAt"]:
            resolve_board_card(room, now)
            return True
    elif card["deadline"] is not None and now >= card["deadline"]:
        card["closingAt"] = now + CARD_RETURN_SECONDS
        return True
    return False

AUCTION_SECONDS = 25

def refresh_auction_clock(auction: dict[str, Any], now: float) -> None:
    auction["deadline"] = now + AUCTION_SECONDS
    auction["duration"] = AUCTION_SECONDS

def start_auction(room: dict[str, Any], position: int) -> None:
    auction = {
        "id": str(uuid.uuid4()),
        "space": position,
        "highBid": 0,
        "highBidder": None,
        "bidders": [p["id"] for p in alive(room)],
        "openingBid": room["board"][position]["price"],
    }
    refresh_auction_clock(auction, time.time())
    room["auction"] = auction
    room["phase"] = "auction"
    room["pendingSpace"] = position
    room["turnDeadline"] = None
    add_log(room, f"Auction started for {room['board'][position]['name']}.", player_ids=(room["currentPlayerId"],))
    finish_if_no_challengers(room)

def record_property_sale(room: dict[str, Any], buyer: dict[str, Any], position: int, amount: int) -> None:
    buyer_id = buyer["id"]
    buyer["cash"] -= amount
    room["owned"][str(position)] = buyer_id
    room.setdefault("deedSales", {})[str(position)] = {"buyerId": buyer_id, "amount": amount}
    buyer.setdefault("properties", []).append(position)
    accounts.increment(room.get("_seatAccounts", {}).get(buyer_id), propertiesBought=1)
    room["lastEvent"] = {
        "id": str(uuid.uuid4()), "kind": "buy", "playerId": buyer_id,
        "from": buyer["position"], "to": buyer["position"], "space": position, "amount": amount,
    }

def settle_auction(room: dict[str, Any]) -> None:
    auction = room["auction"]
    position = auction["space"]
    name = room["board"][position]["name"]
    winner_id = auction["highBidder"]
    if winner_id:
        winner = player_by_id(room, winner_id)
        record_property_sale(room, winner, position, auction["highBid"])
        add_log(room, f"{winner['name']} wins {name} for {money(auction['highBid'])}.", player_ids=(winner["id"],))
    else:
        add_log(room, f"No bids for {name}. The deed stays with the Bank.")
    room["auction"] = None
    room["pendingSpace"] = None
    room["phase"] = "end"
    if "_bankAuctions" in room:
        continue_bank_auctions(room)
    else:
        reset_deadline(room)

def continue_bank_auctions(room: dict[str, Any]) -> None:
    queue = room["_bankAuctions"]
    if queue["spaces"]:
        start_auction(room, queue["spaces"].pop(0))
        return
    room.pop("_bankAuctions")
    room["phase"] = queue["phase"]
    room["pendingSpace"] = queue["pendingSpace"]
    if room["phase"] == "card" and room.get("pendingCard"):
        card = room["pendingCard"]
        if card.get("closingAt"):
            card["closingAt"] = time.time() + CARD_RETURN_SECONDS
        else:
            card["deadline"] = board_card_deadline(room, time.time())
    reset_deadline(room)
    if room["turnDeadline"] is not None and queue["timeLeft"] is not None:
        room["turnDeadline"] = time.time() + queue["timeLeft"]

def minimum_auction_bid(auction: dict[str, Any]) -> int:
    return max(auction["openingBid"], auction["highBid"] + AUCTION_BID_INCREMENT)

def finish_if_no_challengers(room: dict[str, Any]) -> None:
    auction = room["auction"]
    minimum = minimum_auction_bid(auction)
    if not any(p["id"] in auction["bidders"] and p["id"] != auction["highBidder"] and p["cash"] >= minimum
               for p in alive(room)):
        settle_auction(room)

def expire_auction(room: dict[str, Any], now: float) -> bool:
    auction = room["auction"]
    if now < auction["deadline"]:
        return False
    settle_auction(room)
    return True

def finish_trade(room: dict[str, Any], trade: dict[str, Any], status: str, message: str) -> None:
    room.setdefault("deals", []).append({**trade, "status": status, "turn": room["turn"]})
    room["deals"] = room["deals"][-20:]
    room["pendingTrade"] = None
    add_log(room, message, trade.get("id"), player_ids=(trade["fromId"], trade["toId"]))

def cancel_trade_for_departure(room: dict[str, Any], player: dict[str, Any]) -> None:
    trade = room.get("pendingTrade")
    if trade and player["id"] in (trade["fromId"], trade["toId"]):
        finish_trade(room, trade, "canceled", f"The pending trade involving {player['name']} was canceled.")

def return_deeds_to_bank(room: dict[str, Any], player_id: str) -> list[int]:
    returned = sorted(int(space) for space, owner in room["owned"].items() if owner == player_id)
    for position in returned:
        room["owned"].pop(str(position))
        room.get("deedSales", {}).pop(str(position), None)
        room["buildings"].pop(str(position), None)
    room["mortgaged"] = [position for position in room["mortgaged"] if position not in returned]
    return returned


def quit_game(room: dict[str, Any], player_id: str) -> None:
    player = player_by_id(room, player_id)
    if room["status"] != "playing" or not player or player.get("bankrupt"):
        raise ValueError("Only active players can quit a match.")

    returned = return_deeds_to_bank(room, player_id)
    player.update(cash=0, properties=[], getOutCards=0, bankrupt=True, quit=True, jailed=False, jailTurns=0)
    add_log(room, f"{player['name']} quit. Their assets returned to the Bank.", player_ids=(player["id"],))

    cancel_trade_for_departure(room, player)

    finish_if_one_left(room)
    if room["status"] == "finished":
        room.update(auction=None, debt=None, pendingSpace=None, pendingCard=None)
        room.pop("_cardEffect", None)
        room.pop("_cardPaymentRecipients", None)
        room.pop("_jailReleaseRoll", None)
        room.pop("_bankAuctions", None)
        return

    auction = room.get("auction")
    queue = room.get("_bankAuctions")
    if queue is None:
        deadline = room.get("turnDeadline")
        queue = {
            "spaces": [],
            "phase": "end" if auction else room["phase"],
            "pendingSpace": None if auction else room.get("pendingSpace"),
            "timeLeft": max(0, deadline - time.time()) if deadline else None,
        }

    leaving_active_turn = room["currentPlayerId"] == player_id
    if leaving_active_turn:
        if queue["phase"] == "buy" and queue["pendingSpace"] is not None:
            returned.insert(0, queue["pendingSpace"])
        room["currentPlayerId"] = next_alive(room, player_id)["id"]
        room["turn"] += 1
        room["extraRoll"] = False
        room["doublesCount"] = 0
        room["debt"] = None
        room["pendingCard"] = None
        room.pop("_cardEffect", None)
        room.pop("_cardPaymentRecipients", None)
        room.pop("_jailReleaseRoll", None)
        queue.update(phase="roll", pendingSpace=None, timeLeft=None)
        next_player = player_by_id(room, room["currentPlayerId"])
        add_log(room, f"{next_player['name']}'s turn.", player_ids=(next_player["id"],))
    elif (debt := room.get("debt")) and debt.get("creditorId") == player_id:
        debt["creditorId"] = None
        add_log(room, "The outstanding payment is now owed to the Bank.")

    queue["spaces"].extend(returned)
    if auction:
        if queue["spaces"] or leaving_active_turn:
            room["_bankAuctions"] = queue
        if auction["highBidder"] == player_id:
            add_log(room, "Bidding restarted after the highest bidder quit.")
            start_auction(room, auction["space"])
        else:
            auction["bidders"] = [bidder for bidder in auction["bidders"] if bidder != player_id]
            finish_if_no_challengers(room)
    elif queue["spaces"] or leaving_active_turn:
        room["_bankAuctions"] = queue
        continue_bank_auctions(room)

def require_turn(room: dict[str, Any], player_id: str, phase: str | None = None) -> dict[str, Any]:
    player = player_by_id(room, player_id)
    if not player or player.get("bankrupt"):
        raise ValueError("You are not an active player at this table.")
    if room.get("currentPlayerId") != player_id:
        raise ValueError("Wait for your turn.")
    if phase and room.get("phase") != phase:
        raise ValueError("That action is not available right now.")
    return player

def apply_action(room: dict[str, Any], player_id: str, packet: dict[str, Any]) -> None:
    action = packet.get("action")
    if action in LOBBY_REMOVE_ACTIONS:
        if room["status"] != "lobby" or player_id != room["hostId"]:
            raise ValueError("Only the host can remove players before the game starts.")
        target_id = packet.get("targetId")
        if not isinstance(target_id, str) or target_id == player_id:
            raise ValueError("Choose another player to remove.")
        target = player_by_id(room, target_id)
        if not target:
            raise ValueError("That player has already left the lobby.")
        room["players"].remove(target)
        room.get("_seatKeys", {}).pop(target_id, None)
        room.setdefault("_removedPlayerIds", []).append(target_id)
        if uid := room.get("_seatAccounts", {}).pop(target_id, None):
            room.get("_accounts", {}).pop(uid, None)
            room.setdefault("_removedAccountIds", []).append(uid)
        add_log(room, f"{target['name']} was removed from the lobby.")
        return
    if action == "quit_game":
        quit_game(room, player_id)
        return
    if action == "continue_card":
        require_turn(room, player_id, "card")
        card = room.get("pendingCard")
        if not card or card["id"] != packet.get("cardId") or card.get("closingAt"):
            raise ValueError("That card is already being resolved.")
        card["closingAt"] = time.time() + CARD_RETURN_SECONDS
        return
    if room["phase"] == "card":
        raise ValueError("Continue the drawn card to finish this move.")
    if action in ("rename", "choose_color", "settings"):
        p = player_by_id(room, player_id)
        if not p or room["status"] != "lobby":
            raise ValueError("These settings can only change in the lobby.")
        if action == "rename":
            name = str(packet.get("name", "")).strip()[:18]
            if not name: raise ValueError("Enter a nickname.")
            p["name"] = name
        elif action == "choose_color":
            color = packet.get("color")
            if color not in PAWN_COLORS: raise ValueError("Choose an available pawn color.")
            if any(x.get("color") == color and x["id"] != player_id for x in room["players"]):
                raise ValueError("Another player has selected this color.")
            p["color"] = color
        else:
            if player_id != room["hostId"]: raise ValueError("Only the host can change match settings.")
            cash = int(packet.get("startingCash", DEFAULT_STARTING_CASH))
            seconds = int(packet.get("turnSeconds", 120))
            if cash < 5000 or cash > 100000: raise ValueError("Starting cash must be between $5,000 and $100,000.")
            if seconds not in (0, 30, 60, 90, 120, 180, 300): raise ValueError("Choose one of the available turn timers.")
            room["settings"] = {"startingCash": cash, "turnSeconds": seconds}
            for player in room["players"]: player["cash"] = cash
            add_log(room, f"Host set starting cash to {money(cash)} and the turn timer to {str(seconds) + ' seconds' if seconds else 'unlimited'}.")
        return
    if action == "choose_theme":
        if player_id != room["hostId"] or room["status"] != "lobby":
            raise ValueError("Only the host can choose the board before the game starts.")
        theme = packet.get("theme", "companies")
        room['board'] = make_board(BOARD, theme)
        room["theme"] = theme
        add_log(room, f"The host selected {THEMES[theme]['name']}.")
        return
    if action == "choose_token":
        p = player_by_id(room, player_id)
        if not p or room["status"] != "lobby":
            raise ValueError("Tokens can only be changed in the lobby.")
        token = packet.get("token")
        if token not in TOKENS:
            raise ValueError("That token is not available.")
        if any(x["token"] == token and x["id"] != player_id for x in room["players"]):
            raise ValueError("That token has already been picked.")
        p["token"] = token
        return
    if action in ("settle_debt", "declare_bankruptcy"):
        debt = room.get("debt")
        p = player_by_id(room, player_id)
        if not debt or not p or debt.get("payerId") != player_id or room.get("phase") != "debt":
            raise ValueError("There is no debt waiting for you.")
        creditor = player_by_id(room, debt["creditorId"]) if debt.get("creditorId") else None
        if action == "settle_debt":
            if p["cash"] < debt["amount"]:
                raise ValueError(f"You still need {money(debt['amount'] - p['cash'])} to settle this debt.")
            jail_roll = room.pop("_jailReleaseRoll", None)
            before_move = snapshot_room(room) if jail_roll else None
            p["cash"] -= debt["amount"]
            if creditor:
                creditor["cash"] += debt["amount"]
                if debt["reason"].startswith("in rent to "):
                    accounts.increment(account_for_seat(room, creditor["id"]), rentCollected=debt["amount"])
            room["debt"] = None; room["phase"] = "end"
            add_log(room, f"{p['name']} settled the debt for {money(debt['amount'])}.", player_ids=(p["id"],))
            if jail_roll:
                leave_jail_after_roll(room, p, jail_roll)
                start_follow_up_movement(room, p, before_move, "jail_move", list(range(11, 11 + jail_roll)), time.time())
            elif "_cardPaymentRecipients" in room:
                pay_card_recipients(room, p)
                if room["debt"] and "reconnectDeadline" in debt:
                    room["debt"]["reconnectDeadline"] = debt["reconnectDeadline"]
            return
        returned = []
        if creditor:
            creditor["cash"] += p["cash"]
            for key, owner in list(room["owned"].items()):
                if owner == p["id"]:
                    room["owned"][key] = creditor["id"]
                    creditor.setdefault("properties", []).append(int(key))
        else:
            returned = return_deeds_to_bank(room, player_id)
        p["cash"] = 0; p["properties"] = []; p["bankrupt"] = True
        room["debt"] = None
        room.pop("_cardPaymentRecipients", None)
        room.pop("_jailReleaseRoll", None)
        add_log(room, f"{p['name']} went bankrupt.", player_ids=(p["id"],))
        cancel_trade_for_departure(room, p)
        finish_if_one_left(room)
        if room["status"] != "finished":
            nxt = next_alive(room, player_id)
            room["currentPlayerId"] = nxt["id"] if nxt else None
            room["phase"] = "roll"; room["turn"] += 1; room["doublesCount"] = 0
            room["extraRoll"] = False
            if returned:
                room["_bankAuctions"] = {"spaces": returned, "phase": "roll", "pendingSpace": None, "timeLeft": None}
                continue_bank_auctions(room)
        return
    if action == "propose_trade":
        p = player_by_id(room, player_id)
        if not p or p.get("bankrupt") or room.get("status") != "playing" or room.get("phase") not in ("roll", "end", "debt"):
            raise ValueError("Make a trade between rolls or after the current move is resolved.")
        pending = room.get("pendingTrade")
        counter = "counterTradeId" in packet
        target_id = str(packet.get("targetId", ""))
        if counter:
            if (not pending or pending.get("id") != packet["counterTradeId"] or
                    pending["toId"] != player_id or pending["fromId"] != target_id):
                raise ValueError("This trade offer is no longer open to a counteroffer.")
        elif pending:
            raise ValueError("Resolve the open trade offer first.")
        target = player_by_id(room, target_id)
        if not target or target.get("bankrupt") or target_id == player_id:
            raise ValueError("Choose another active player.")
        offer_cash = max(0, int(packet.get("offerCash", 0)))
        request_cash = max(0, int(packet.get("requestCash", 0)))
        offer_properties = list(dict.fromkeys(int(i) for i in packet.get("offerProperties", [])))
        request_properties = list(dict.fromkeys(int(i) for i in packet.get("requestProperties", [])))
        if offer_cash > p["cash"] or request_cash > target["cash"]:
            raise ValueError("A player does not have enough cash for this offer.")
        if not offer_cash and not request_cash and not offer_properties and not request_properties:
            raise ValueError("Add cash or a property to the trade.")
        for position in offer_properties:
            if room["owned"].get(str(position)) != player_id:
                raise ValueError("You can only offer properties you own.")
        for position in request_properties:
            if room["owned"].get(str(position)) != target_id:
                raise ValueError("You can only request properties owned by that player.")
        developed = room.get("buildings", {})
        mortgaged = room.get("mortgaged", [])
        if any(any(developed.get(str(member), 0) for member in GROUPS[PROPERTY_INFO[i][0]]) for i in offer_properties + request_properties if i in PROPERTY_INFO):
            raise ValueError("Sell buildings before trading a developed property.")
        if any(i in mortgaged for i in offer_properties + request_properties):
            raise ValueError("Unmortgage a property before trading it.")
        trade = {
            "id": str(uuid.uuid4()), "fromId": player_id, "toId": target_id,
            "offerCash": offer_cash, "requestCash": request_cash,
            "offerProperties": offer_properties, "requestProperties": request_properties,
            "shared": True,
        }
        if counter:
            finish_trade(room, pending, "countered", f"{p['name']} countered {target['name']}'s trade offer.")
        room["pendingTrade"] = trade
        add_log(room, f"{p['name']} offered a trade to {target['name']}.", trade["id"], player_ids=(p["id"], target["id"]))
        return
    if action in ("accept_trade", "reject_trade", "cancel_trade"):
        trade = room.get("pendingTrade")
        if room["status"] != "playing" or not trade or trade.get("id") != packet.get("tradeId"):
            raise ValueError("This trade offer is no longer open.")
        target = player_by_id(room, trade["toId"])
        trader = player_by_id(room, trade["fromId"])
        if not target or not trader or target.get("bankrupt") or trader.get("bankrupt"):
            raise ValueError("A player in this trade is no longer active.")
        if action == "cancel_trade":
            if player_id != trade["fromId"]:
                raise ValueError("Only the sender can withdraw this offer.")
            finish_trade(room, trade, "withdrawn", f"{trader['name']} withdrew their trade offer to {target['name']}.")
            return
        if player_id != trade["toId"]:
            raise ValueError("Only the recipient can respond to this offer.")
        if action == "reject_trade":
            finish_trade(room, trade, "rejected", f"{target['name']} declined {trader['name']}'s trade.")
            return
        if room["phase"] == "auction":
            raise ValueError("Wait for the auction to finish before accepting a trade.")
        if trader["cash"] < trade["offerCash"] or target["cash"] < trade["requestCash"]:
            raise ValueError("A player's cash changed; the trade cannot be completed.")
        for position in trade["offerProperties"]:
            if room["owned"].get(str(position)) != trader["id"]: raise ValueError("An offered property changed owners.")
        for position in trade["requestProperties"]:
            if room["owned"].get(str(position)) != target["id"]: raise ValueError("A requested property changed owners.")
        for position in trade["offerProperties"] + trade["requestProperties"]:
            if position in room.get("mortgaged", []): raise ValueError("An offered property was mortgaged. Withdraw and make a new offer.")
            if position in PROPERTY_INFO and any(room.get("buildings", {}).get(str(i), 0) for i in GROUPS[PROPERTY_INFO[position][0]]): raise ValueError("Buildings changed in a traded group. Make a new offer.")
        trader["cash"] += trade["requestCash"] - trade["offerCash"]
        target["cash"] += trade["offerCash"] - trade["requestCash"]
        for position in trade["offerProperties"]:
            room["owned"][str(position)] = target["id"]
            trader["properties"].remove(position); target["properties"].append(position)
        for position in trade["requestProperties"]:
            room["owned"][str(position)] = trader["id"]
            target["properties"].remove(position); trader["properties"].append(position)
        finish_trade(room, trade, "accepted", f"{trader['name']} and {target['name']} completed a trade.")
        return
    if action == "start":
        if player_id != room["hostId"] or room["status"] != "lobby":
            raise ValueError("Only the host can start this game.")
        if len(room["players"]) < 2:
            raise ValueError("Invite at least one friend before starting.")
        room["status"] = "playing"; room["phase"] = "roll"; room["currentPlayerId"] = room["players"][0]["id"]
        room["turn"] = 1; room["extraRoll"] = False; room["doublesCount"] = 0
        for player in room["players"]:
            player["cash"] = room.get("settings", {}).get("startingCash", DEFAULT_STARTING_CASH)
            accounts.increment(room.get("_seatAccounts", {}).get(player["id"]), gamesPlayed=1)
        add_log(room, f"The game is on. {room['players'][0]['name']} rolls first.", player_ids=(player_id,))
        return
    if action == "roll":
        p = require_turn(room, player_id, "roll")
        if p.get("jailed"):
            d1, d2 = random.randint(1, 6), random.randint(1, 6)
            room["dice"] = [d1, d2]
            room["extraRoll"] = False
            if d1 == d2:
                add_log(room, f"{p['name']} rolled doubles to leave Jail.", player_ids=(p["id"],))
                leave_jail_after_roll(room, p, d1 + d2)
            else:
                p["jailTurns"] = p.get("jailTurns", 0) + 1
                if p["jailTurns"] >= 3:
                    transfer_or_bankrupt(room, p, JAIL_BAIL, None, "to leave Jail")
                    if room["debt"]:
                        room["_jailReleaseRoll"] = d1 + d2
                    else:
                        leave_jail_after_roll(room, p, d1 + d2)
                else:
                    room["phase"] = "end"; add_log(room, f"{p['name']} stays in Jail ({p['jailTurns']}/3).", player_ids=(p["id"],))
            return
        d1, d2 = random.randint(1, 6), random.randint(1, 6)
        room["dice"] = [d1, d2]
        if d1 == d2:
            room["doublesCount"] = room.get("doublesCount", 0) + 1
            if room["doublesCount"] >= 3:
                send_to_jail(room, p, "three doubles in a row")
                return
            room["extraRoll"] = True
        else:
            room["extraRoll"] = False
        old = p["position"]; p["position"] = (old + d1 + d2) % 40
        if p["position"] < old:
            p["cash"] += GO_SALARY; add_log(room, f"{p['name']} passed GO and collected {money(GO_SALARY)}.", player_ids=(p["id"],))
        land_on(room, p, d1 + d2)
        return
    if action == "pay_jail":
        p = require_turn(room, player_id, "roll")
        if not p.get("jailed"):
            raise ValueError("You are not in Jail.")
        if p["cash"] < JAIL_BAIL:
            raise ValueError(f"You need {money(JAIL_BAIL)} to pay bail.")
        p["cash"] -= JAIL_BAIL; p["jailed"] = False; p["jailTurns"] = 0
        add_log(room, f"{p['name']} pays {money(JAIL_BAIL)} to leave Jail.", player_ids=(p["id"],))
        return
    if action == "use_jail_card":
        p = require_turn(room, player_id, "roll")
        if not p.get("jailed") or p.get("getOutCards", 0) < 1:
            raise ValueError("You do not have a Get Out of Jail Free card.")
        p["getOutCards"] -= 1; p["jailed"] = False; p["jailTurns"] = 0
        add_log(room, f"{p['name']} uses a Get Out of Jail Free card.", player_ids=(p["id"],))
        return
    if action == "buy":
        p = require_turn(room, player_id, "buy")
        text = str(room.get("pendingSpace") if room.get("pendingSpace") is not None else p["position"])
        space_id = int(text)
        price = room['board'][space_id]["price"]
        if p["cash"] < price: raise ValueError("You do not have enough cash to buy this property.")
        record_property_sale(room, p, space_id, price)
        room["phase"] = "end"; room["pendingSpace"] = None
        add_log(room, f"{p['name']} bought {room['board'][space_id]['name']} for {money(price)}.", player_ids=(p["id"],))
        return
    if action == "decline":
        p = require_turn(room, player_id, "buy")
        pending = room.get("pendingSpace")
        start_auction(room, pending if pending is not None else p["position"])
        return
    if action in ("bid", "pass_bid"):
        auction = room.get("auction")
        if room.get("phase") != "auction" or not auction:
            raise ValueError("There is no active auction.")
        auction_id = auction.get("id")
        # Tabs opened before the auction ID was added can still finish a match.
        if packet.get("auctionId", auction_id) != auction_id:
            raise ValueError("That auction has ended. Review the current deed before bidding or passing.")
        now = time.time()
        if now >= auction["deadline"]:
            raise ValueError("Bidding has closed.")
        p = player_by_id(room, player_id)
        if not p or p.get("bankrupt") or player_id not in auction["bidders"]:
            raise ValueError("You are no longer bidding in this auction.")
        if player_id == auction["highBidder"]:
            raise ValueError("You already have the highest bid.")
        if action == "bid":
            amount = packet.get("amount")
            minimum = minimum_auction_bid(auction)
            if type(amount) is not int or not minimum <= amount <= p["cash"]:
                raise ValueError(f"Bid at least {money(minimum)} and stay within your cash.")
            auction["highBid"] = amount
            auction["highBidder"] = player_id
            refresh_auction_clock(auction, now)
            add_log(room, f"{p['name']} bids {money(amount)} for {room['board'][auction['space']]['name']}.", player_ids=(p["id"],))
        else:
            auction["bidders"].remove(player_id)
            add_log(room, f"{p['name']} passes on the auction.", player_ids=(p["id"],))
        finish_if_no_challengers(room)
        return
    if action in ("build", "sell_building", "mortgage", "unmortgage"):
        p = player_by_id(room, player_id)
        if not p or p.get("bankrupt") or room.get("currentPlayerId") != player_id:
            raise ValueError("Wait for your turn.")
        if room.get("phase") not in ("end", "roll", "debt"):
            raise ValueError("Finish the current move before managing properties.")
        if room.get("phase") == "debt" and ((room.get("debt") or {}).get("payerId") != player_id or action == "build"):
            raise ValueError("You can sell buildings or mortgage properties to raise cash for this debt.")
        position = int(packet.get("space", -1))
        if room["owned"].get(str(position)) != p["id"]:
            raise ValueError("Choose a property you own.")
        if position in PROPERTY_INFO:
            group, price, _, build_cost = PROPERTY_INFO[position]
            group_positions = GROUPS[group]
        elif action in ("mortgage", "unmortgage"):
            price = room["board"][position]["price"]
            group_positions = [position]
        else:
            raise ValueError("You can only build on properties with a color group.")
        levels = room.setdefault("buildings", {})
        level = int(levels.get(str(position), 0))
        mortgaged = room.setdefault("mortgaged", [])
        if action == "build":
            if room.get("_lastBuildTurns", {}).get(group) == room["turn"]:
                raise ValueError("You can build one house or hotel per color set per turn.")
            if not all(room["owned"].get(str(i)) == p["id"] for i in group_positions):
                raise ValueError("Own the full color group before building.")
            if any(i in mortgaged for i in group_positions):
                raise ValueError("Unmortgage every property in this group before building.")
            group_levels = [int(levels.get(str(i), 0)) for i in group_positions]
            if level >= 5 or level > min(group_levels):
                raise ValueError("Build evenly across the color group. This property is not next.")
            if p["cash"] < build_cost:
                raise ValueError("You do not have enough cash to build.")
            house_stock = 32 - sum(int(v) for v in levels.values() if int(v) < 5)
            hotel_stock = 12 - sum(1 for v in levels.values() if int(v) == 5)
            if level == 4 and hotel_stock < 1:
                raise ValueError("The bank has no hotels left.")
            if level < 4 and house_stock < 1:
                raise ValueError("The bank has no houses left.")
            levels[str(position)] = level + 1
            p["cash"] -= build_cost
            room.setdefault("_lastBuildTurns", {})[group] = room["turn"]
            add_log(room, f"{p['name']} built {'a hotel' if level == 4 else 'a house'} on {room['board'][position]['name']} for {money(build_cost)}.", player_ids=(p["id"],))
            return
        if action == "sell_building":
            if level < 1:
                raise ValueError("This property has no building to sell.")
            group_levels = [int(levels.get(str(i), 0)) for i in group_positions]
            if level < max(group_levels):
                raise ValueError("Sell buildings evenly across the color group.")
            if level == 5:
                house_stock = 32 - sum(int(v) for v in levels.values() if int(v) < 5)
                if house_stock < 4:
                    raise ValueError("The bank needs four houses available to exchange for this hotel.")
                levels[str(position)] = 4
                add_log(room, f"{p['name']} sold the hotel on {room['board'][position]['name']}.", player_ids=(p["id"],))
            else:
                levels[str(position)] = level - 1
                add_log(room, f"{p['name']} sold a house on {room['board'][position]['name']}.", player_ids=(p["id"],))
            p["cash"] += build_cost // 2
            if levels.get(str(position), 0) == 0: levels.pop(str(position), None)
            return
        if action == "mortgage":
            if any(int(levels.get(str(i), 0)) for i in group_positions):
                raise ValueError("Sell every building in this color group before mortgaging it.")
            if position in mortgaged:
                raise ValueError("This property is already mortgaged.")
            mortgaged.append(position); p["cash"] += price // 2
            add_log(room, f"{p['name']} mortgaged {room['board'][position]['name']} for {money(price // 2)}.", player_ids=(p["id"],))
            return
        if position not in mortgaged:
            raise ValueError("This property is not mortgaged.")
        payoff = price // 2 + price // 20
        if p["cash"] < payoff:
            raise ValueError(f"You need {money(payoff)} to unmortgage this property.")
        mortgaged.remove(position); p["cash"] -= payoff
        add_log(room, f"{p['name']} unmortgaged {room['board'][position]['name']} for {money(payoff)}.", player_ids=(p["id"],))
        return
    raise ValueError("That move is not available yet.")

@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "Monopoly World Tour"}

def account_for_seat(room, player_id):
    return room.get("_seatAccounts", {}).get(player_id)

def reset_deadline(room, extra=0):
    seconds = room.get("settings", {}).get("turnSeconds", 0)
    room["turnDeadline"] = time.time() + seconds + extra if seconds and room["status"] == "playing" and room["phase"] not in ("debt", "auction", "card") else None

def advance_completed_turn(room: dict[str, Any]) -> bool:
    if room["status"] != "playing" or room["phase"] != "end":
        return False
    player = player_by_id(room, room["currentPlayerId"])
    room["phase"] = "roll"
    if room.get("extraRoll") and not player.get("jailed"):
        add_log(room, f"{player['name']} rolled doubles and goes again.", player_ids=(player["id"],))
    else:
        next_player = next_alive(room, player["id"])
        room["currentPlayerId"] = next_player["id"]
        room["turn"] += 1
        room["doublesCount"] = 0
        add_log(room, f"{next_player['name']}'s turn.", player_ids=(next_player["id"],))
    room["extraRoll"] = False
    reset_deadline(room)
    return True

def execute(room, player_id, packet):
    if time.time() < room.get("_revealAt", 0):
        raise ValueError("Wait for the pawn to finish moving.")
    before = snapshot_room(room)
    old_player = deepcopy(player_by_id(room, player_id))
    old_turn = room.get("turn")
    apply_action(room, player_id, packet)
    if room["status"] == "lobby":
        room["_lobbyActiveAt"] = time.time()
    player = player_by_id(room, player_id)
    action = packet.get("action")
    event = {"id": str(uuid.uuid4()), "kind": action, "playerId": player_id,
             "from": old_player["position"] if old_player else 0, "to": player["position"] if player else 0,
             "dice": room.get("dice"), "space": player["position"] if player else None,
             "teleport": bool(player and player.get("jailed"))}
    if action == "roll":
        steps = sum(room.get("dice") or [])
        path = [(event["from"] + step) % 40 for step in range(1, steps + 1)]
        if player.get("jailed"):
            path = [10] if event["from"] != 10 else []
        elif old_player.get("jailed") and player["position"] == 10:
            path = []
        elif path and path[-1] != event["to"]:
            last = path[-1]
            if event["to"] == (last - 3) % 40:
                path += [(last - step) % 40 for step in range(1, 4)]
            else:
                path += [(last + step) % 40 for step in range(1, (event["to"] - last + 40) % 40 + 1)]
        event["path"] = path
        duration = ROLL_MOVEMENT_LEAD_SECONDS + len(path) * TOKEN_STEP_SECONDS + .2
        event["startedAt"] = time.time()
        event["movementAt"] = event["startedAt"] + ROLL_MOVEMENT_LEAD_SECONDS
        event["revealAt"] = event["startedAt"] + duration
        room["_beforeRoll"] = before
        room["_revealAt"] = event["revealAt"]
        if room["phase"] == "card":
            room["pendingCard"]["deadline"] = board_card_deadline(room, event["revealAt"])
        if room.get("turnDeadline"):
            room["turnDeadline"] += duration
        accounts.increment(account_for_seat(room, player_id), turnsPlayed=1)
    if room.get("lastEvent") == before.get("lastEvent"):
        room["lastEvent"] = event
    if action == "start" or old_turn != room.get("turn") or before.get("currentPlayerId") != room.get("currentPlayerId"):
        reset_deadline(room)
    if room["phase"] == "debt" or room["status"] == "finished":
        room["turnDeadline"] = None
    if action != "roll" and time.time() >= room.get("_revealAt", 0):
        advance_completed_turn(room)

@app.get("/api/me")
async def me(request: Request):
    uid = accounts.request_uid(request)
    if not uid:
        raise HTTPException(status_code=401, detail="Sign in to view your statistics.")
    now = time.time()
    matches = [{"code": room["code"], "status": room["status"], "theme": room.get("theme", "companies"),
                "name": player_by_id(room, room["_accounts"][uid])["name"]}
               for room in rooms.values() if uid in room.get("_accounts", {}) and not room_has_expired(room, now)]
    return {"stats": accounts.profile(uid), "matches": list(reversed(matches))[:20]}

@app.post("/api/rooms")
async def create_room(data: CreateRoom, request: Request):
    uid = accounts.request_uid(request)
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Enter a nickname.")
    async with lock:
        code = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))
        while code in rooms:
            code = "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(6))
        player = {"id": data.playerId, "name": name, "token": TOKENS[0], "color": PAWN_COLORS[0], "cash": DEFAULT_STARTING_CASH,
                  "position": 0, "properties": [], "connected": False, "jailed": False, "bankrupt": False, "account": bool(uid)}
        room = {"code": code, "status": "lobby", "hostId": data.playerId, "players": [player], "turn": 0, "phase": "lobby",
                "currentPlayerId": None, "dice": None, "lastAction": "", "auction": None, "owned": {}, "deedSales": {}, "buildings": {},
                "mortgaged": [], "pendingTrade": None, "deals": [], "debt": None, "log": [f"{name} created the table."], "logPlayerIds": [{"ids": [data.playerId]}],
                "board": make_board(BOARD, data.theme), "theme": data.theme, "extraRoll": False, "doublesCount": 0,
                "settings": {"startingCash": DEFAULT_STARTING_CASH, "turnSeconds": 120}, "turnDeadline": None,
                "_seatKeys": {data.playerId: data.seatKey}, "_accounts": {uid: data.playerId} if uid else {},
                "_seatAccounts": {data.playerId: uid} if uid else {}, "_economyScale": ECONOMY_SCALE,
                "_lobbyActiveAt": time.time()}
        rooms[code] = room
        await persist_rooms({code})
        return {"room": public_room(room, data.playerId), "selfId": data.playerId}

@app.post("/api/rooms/{code}/join")
async def join_room(code: str, data: JoinRoom, request: Request):
    uid = accounts.request_uid(request)
    async with lock:
        room = safe_room(code)
        if data.playerId in room.get("_removedPlayerIds", ()) or uid in room.get("_removedAccountIds", ()):
            raise HTTPException(status_code=403, detail="The host removed you from this table.")
        player_id = room.get("_accounts", {}).get(uid, data.playerId) if uid else data.playerId
        existing = player_by_id(room, player_id)
        if existing:
            owner = account_for_seat(room, player_id)
            if owner:
                allowed = uid == owner
            else:
                allowed = secrets.compare_digest(room.get("_seatKeys", {}).get(player_id, ""), data.seatKey)
            if not allowed:
                raise HTTPException(status_code=403, detail="Sign in with this seat's account or use the original guest browser.")
            # A new device recovers the account's seat; the match nickname stays the same.
            if uid and not owner:
                room.setdefault("_accounts", {})[uid] = player_id
                room.setdefault("_seatAccounts", {})[player_id] = uid
                existing["account"] = True
                if room["status"] == "playing":
                    accounts.increment(uid, gamesPlayed=1)
        else:
            if room["status"] != "lobby":
                raise HTTPException(status_code=409, detail="This match has started. Sign in to recover your seat, or use the browser you joined with.")
            if len(room["players"]) >= 5:
                raise HTTPException(status_code=409, detail="This table is full.")
            name = data.name.strip()
            if not name:
                raise HTTPException(status_code=422, detail="Enter a nickname.")
            token = next(t for t in TOKENS if t not in {p["token"] for p in room["players"]})
            color = next(c for c in PAWN_COLORS if c not in {p.get("color") for p in room["players"]})
            room["players"].append({"id": player_id, "name": name, "token": token, "color": color,
                "cash": room.get("settings", {}).get("startingCash", DEFAULT_STARTING_CASH), "position": 0, "properties": [],
                "connected": False, "jailed": False, "bankrupt": False, "account": bool(uid)})
            room.setdefault("_seatKeys", {})[player_id] = data.seatKey
            if uid:
                room.setdefault("_accounts", {})[uid] = player_id
                room.setdefault("_seatAccounts", {})[player_id] = uid
            add_log(room, f"{name} joined the table.", player_ids=(player_id,))
            room["_lobbyActiveAt"] = time.time()
        await persist_rooms({room["code"]})
    await broadcast(room["code"])
    return {"room": public_room(room, player_id), "selfId": player_id}

@app.get("/api/rooms/{code}")
async def get_room(code: str):
    return {"room": public_room(safe_room(code))}

@app.websocket("/ws/{code}")
async def room_socket(websocket: WebSocket, code: str, playerId: str = "", seatKey: str = ""):
    await websocket.accept()
    uid = None
    try:
        if not playerId:
            handshake = await asyncio.wait_for(websocket.receive_json(), timeout=15)
            if handshake.get("type") != "authenticate":
                await websocket.close(code=4401)
                return
            playerId = str(handshake.get("playerId", ""))
            seatKey = str(handshake.get("seatKey", ""))
            uid = accounts.verify(handshake.get("idToken"))
    except WebSocketDisconnect:
        return
    except (HTTPException, asyncio.TimeoutError, ValueError):
        await websocket.close(code=4401)
        return
    room_code = code.upper()
    async with lock:
        room = rooms.get(room_code)
        if not room or room_has_expired(room, time.time()):
            await websocket.close(code=4404)
            return
        if playerId in room.get("_removedPlayerIds", ()) or uid in room.get("_removedAccountIds", ()):
            await websocket.close(code=4403)
            return
        player = player_by_id(room, playerId)
        owner = account_for_seat(room, playerId)
        stored_key = room.get("_seatKeys", {}).get(playerId)
        allowed = uid == owner if owner else stored_key and secrets.compare_digest(stored_key, seatKey)
        if not player or not allowed:
            await websocket.close(code=4401)
            return
        connections.setdefault(room_code, set()).add(websocket)
        connection_players[websocket] = playerId
        player["connected"] = True
        paused_at = None
        if not player.get("bankrupt"):
            room.pop("_abandonedAt", None)
            paused_at = room.pop("_clockPausedAt", None)
        debt = room.get("debt")
        if debt and debt["payerId"] == playerId:
            debt.pop("reconnectDeadline", None)
        if paused_at:
            now = time.time()
            if debt and "reconnectDeadline" in debt:
                debt["reconnectDeadline"] = now + max(0, debt["reconnectDeadline"] - paused_at)
            if room["phase"] == "auction" and (auction := room.get("auction")):
                auction["deadline"] = now + max(0, auction["deadline"] - paused_at)
            elif room["phase"] == "card" and (card := room.get("pendingCard")):
                clock = "closingAt" if card.get("closingAt") else "deadline"
                if card.get(clock) is not None:
                    card[clock] += max(0, now - paused_at)
            else:
                reset_deadline(room)
        await persist_rooms({room_code})
    await broadcast(room_code)
    try:
        while True:
            packet = await websocket.receive_json()
            if packet.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
                continue
            if packet.get("type") != "action":
                continue
            removed_sockets = []
            async with lock:
                room = rooms.get(room_code)
                if websocket not in connection_players:
                    return
                if room is None or room_has_expired(room, time.time()):
                    await websocket.close(code=4404)
                    return
                if not player_by_id(room, playerId):
                    await websocket.close(code=4403)
                    return
                action_id = packet.get("requestId")
                key = f"{playerId}:{action_id}" if action_id else None
                if key and key in room.get("_requestIds", []):
                    continue
                previous = deepcopy(room)
                try:
                    execute(room, playerId, packet)
                    if key:
                        room.setdefault("_requestIds", []).append(key)
                        room["_requestIds"] = room["_requestIds"][-100:]
                    await persist_rooms({room_code})
                except (ValueError, TypeError, KeyError) as error:
                    rooms[room_code] = previous
                    await websocket.send_json({"type": "error", "message": str(error)})
                    continue
                if packet.get("action") in LOBBY_REMOVE_ACTIONS:
                    removed_sockets = detach_room_sockets(room_code, packet["targetId"])
            if removed_sockets:
                await asyncio.gather(*(socket.close(code=4403) for socket in removed_sockets), return_exceptions=True)
            await broadcast(room_code)
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        disconnected = False
        async with lock:
            if connection_players.pop(websocket, None) is not None:
                connections.get(room_code, set()).discard(websocket)
                room = rooms.get(room_code)
                p = player_by_id(room, playerId) if room else None
                if p:
                    p["connected"] = any(connection_players.get(s) == playerId for s in connections.get(room_code, ()))
                    if room["status"] == "playing" and not any(x.get("connected") for x in alive(room)):
                        now = time.time()
                        room.setdefault("_clockPausedAt", now)
                        room.setdefault("_abandonedAt", now)
                    await persist_rooms({room_code})
                    disconnected = True
        if disconnected:
            await broadcast(room_code)

def tick_disconnected_debt(room, now):
    debt = room["debt"]
    payer = player_by_id(room, debt["payerId"])
    if payer["connected"]:
        return debt.pop("reconnectDeadline", None) is not None
    deadline = debt.get("reconnectDeadline")
    if deadline is None:
        debt["reconnectDeadline"] = now + DEBT_RECONNECT_SECONDS
        return True
    if now < deadline:
        return False
    action = "settle_debt" if payer["cash"] >= debt["amount"] else "declare_bankruptcy"
    add_log(room, f"{payer['name']}'s reconnect time expired. The table continues automatically.", player_ids=(payer["id"],))
    execute(room, payer["id"], {"action": action})
    return True


def tick_room(room, now):
    revealed = bool(room.get("_revealAt"))
    if revealed:
        if now < room["_revealAt"]:
            return False
        room.pop("_revealAt")
        room.pop("_beforeRoll", None)
    if room["status"] != "playing":
        return revealed
    if not any(p.get("connected") for p in alive(room)):
        changed = revealed or "_clockPausedAt" not in room or "_abandonedAt" not in room
        room.setdefault("_clockPausedAt", now)
        room.setdefault("_abandonedAt", now)
        return changed
    if advance_completed_turn(room):
        return True
    if room["phase"] == "card" and room.get("pendingCard"):
        return tick_board_card(room, now) or revealed
    if room["phase"] == "auction" and room.get("auction"):
        if expire_auction(room, now):
            advance_completed_turn(room)
            return True
        return revealed
    if room["phase"] == "debt" and room.get("debt"):
        return tick_disconnected_debt(room, now) or revealed
    if room.get("turnDeadline") and now >= room["turnDeadline"]:
        action = {"roll": "roll", "buy": "decline"}.get(room["phase"])
        if action:
            pid = room["currentPlayerId"]
            add_log(room, f"{player_by_id(room, pid)['name']}'s timer expired. The table continues automatically.", player_ids=(pid,))
            execute(room, pid, {"action": action})
            reset_deadline(room, max(0, room.get("_revealAt", now) - now))
            return True
    return revealed


async def room_clock():
    next_expiry_check = 0
    next_save_retry = 0
    pending_saves: set[str] = set()
    while True:
        await asyncio.sleep(.2)
        expired_sockets = []
        async with lock:
            now = time.time()
            changed = [code for code, room in rooms.items() if tick_room(room, now)]
            pending_saves.update(changed)
            pending_saves.intersection_update(rooms)
            if pending_saves and now >= next_save_retry:
                try:
                    await persist_rooms(pending_saves)
                except (OSError, GoogleAPIError):
                    next_save_retry = now + 1
                    logger.exception("Could not save room clock changes. Retrying.")
                else:
                    pending_saves.clear()
            if now >= next_expiry_check:
                next_expiry_check = now + 30
                try:
                    for code in expire_rooms(now):
                        expired_sockets.extend(detach_room_sockets(code))
                except OSError:
                    logger.exception("Could not delete expired rooms from local storage")
        if expired_sockets:
            await asyncio.gather(*(socket.close(code=4404) for socket in expired_sockets), return_exceptions=True)
        for code in set(changed):
            await broadcast(code)
