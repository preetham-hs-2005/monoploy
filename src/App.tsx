import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { User } from "firebase/auth";
import { auth, authHeaders } from "./auth";
import { AccountPanel } from "./AccountPanel";
import {
  Modal,
  Rules,
  Portfolio,
  TradeBuilder,
  TradeSummary,
} from "./GamePanels";
import "./experience.css";
import "./App.css";
import "./board.css";
import "./tabletop.css";
import { PropertyCard, Buildings } from "./PropertyCard";
import { rentText } from "./rent";
import { AuctionNotice, AuctionPanel } from "./AuctionPanel";
import { Dice, Pawn } from "./gameMotion";
import {
  PLAYER_COLORS,
  ROLL_MS,
  STEP_MS,
  gridPosition,
  movementSteps,
} from "./motion";
import type { GameEvent } from "./gameMotion";

import { THEMES, GROUP_COLORS } from "./types";
import type { Room, Player, Space, Profile } from "./types";

const API =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:8000" : location.origin);
const WS = import.meta.env.VITE_WS_URL || API.replace(/^http/, "ws");
const PAWN_COLORS = [
  "#db4771",
  "#357ce0",
  "#e5a524",
  "#8653ca",
  "#159d82",
  "#ed793e",
  "#29bed0",
  "#8794a7",
];
const COLOR_NAMES: Record<string, string> = {
  "#db4771": "Rose",
  "#357ce0": "Blue",
  "#e5a524": "Gold",
  "#8653ca": "Purple",
  "#159d82": "Green",
  "#ed793e": "Orange",
  "#29bed0": "Cyan",
  "#8794a7": "Silver",
};
const TOKEN_LIST = ["🚀", "🦊", "🐸", "🐙", "🦄", "🐼", "🐝", "🦖"];
const COMPANY_MARKS: Record<string, string> = {
  "McDonald’s": "M",
  Starbucks: "✳",
  Zara: "Z",
  Adidas: "Ⅲ",
  Nike: "✓",
  Spotify: "◖",
  Netflix: "N",
  Disney: "D",
  Toyota: "T",
  BMW: "✦",
  Tesla: "T",
  eBay: "e",
  Shopify: "S",
  Amazon: "a",
  Samsung: "S",
  Apple: "●",
  Microsoft: "▦",
  Anthropic: "A",
  "Google DeepMind": "G",
  OpenAI: "◎",
  AMD: "A",
  NVIDIA: "N",
  DHL: "D",
  FedEx: "F",
  UPS: "U",
  Maersk: "M",
  "AT&T": "◉",
  Vodafone: "V",
};

function getIdentity() {
  let id = localStorage.getItem("monopoly-player-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("monopoly-player-id", id);
  }
  return id;
}
function money(amount: number) {
  return `$${amount.toLocaleString()}`;
}
function App() {
  const [room, setRoom] = useState<Room | null>(null);
  const [selfId, setSelfId] = useState(getIdentity);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [portfolioId, setPortfolioId] = useState<string | null>(null);
  const [tradeModal, setTradeModal] = useState(false);
  const [tradePartner, setTradePartner] = useState("");
  const [dealsOpen, setDealsOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [dark, setDark] = useState(
    () =>
      localStorage.getItem("monopoly-theme") === "dark" ||
      (!localStorage.getItem("monopoly-theme") &&
        matchMedia("(prefers-color-scheme: dark)").matches),
  );
  const [inviteInfo, setInviteInfo] = useState<{
    code: string;
    status: string;
    theme: string;
  } | null>(null);
  const [inviteLoading, setInviteLoading] = useState(
    !!new URLSearchParams(location.search).get("room"),
  );
  const [inviteError, setInviteError] = useState("");
  const [draftName, setDraftName] = useState("");
  const [settingsCash, setSettingsCash] = useState(1500);
  const [settingsTime, setSettingsTime] = useState(120);
  const motionTimers = useRef<number[]>([]);
  const seenEvent = useRef("");
  useEffect(
    () =>
      onAuthStateChanged(auth, (value) => {
        setUser(value);
        setProfile(null);
        setAuthReady(true);
      }),
    [],
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("monopoly-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    authHeaders()
      .then((headers) => fetch(`${API}/api/me`, { headers }))
      .then((r) => (r.ok ? r.json() : null))
      .then((value) => {
        if (active && value) setProfile(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, room?.status, accountOpen]);
  const [rolling, setRolling] = useState(false);
  const [motionBusy, setMotionBusy] = useState(false);
  const [purchase, setPurchase] = useState<GameEvent | null>(null);
  const seenRoom = useRef("");
  const acceptRoom = useCallback((next: Room) => {
    setRoom(next);
    if (seenRoom.current !== next.code) {
      seenRoom.current = next.code;
      seenEvent.current = next.lastEvent?.id || "";
      return;
    }
    const event = next.lastEvent;
    if (!event || seenEvent.current === event.id) return;
    seenEvent.current = event.id;
    motionTimers.current.forEach(clearTimeout);
    setRolling(false);
    setMotionBusy(false);
    setPurchase(null);
    if (event.kind === "roll") {
      const remaining = Math.max(
        0,
        (event.revealAt ||
          Date.now() / 1000 +
            ROLL_MS / 1000 +
            (movementSteps(event) * STEP_MS) / 1000) *
          1000 -
          Date.now(),
      );
      const rollingRemaining = Math.max(
        0,
        (event.startedAt || Date.now() / 1000) * 1000 + ROLL_MS - Date.now(),
      );
      setRolling(rollingRemaining > 0);
      setMotionBusy(remaining > 0);
      motionTimers.current.push(
        window.setTimeout(() => setRolling(false), rollingRemaining),
      );
      motionTimers.current.push(
        window.setTimeout(() => setMotionBusy(false), remaining + 50),
      );
    }
    if (event.kind === "propose_trade") setTradeModal(false);
    if (event.kind === "buy") {
      setPurchase(event);
      motionTimers.current.push(
        window.setTimeout(() => setPurchase(null), 1900),
      );
    }
  }, []);
  useEffect(() => () => motionTimers.current.forEach(clearTimeout), []);

  const [name, setName] = useState(localStorage.getItem("monopoly-name") || "");
  const [code, setCode] = useState(
    new URLSearchParams(location.search).get("room") || "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [selectedSpace, setSelectedSpace] = useState<number | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const playerId = selfId;
  const [seatKey] = useState(() => {
    let key = localStorage.getItem("monopoly-seat-key");
    if (!key) {
      key = crypto.randomUUID();
      localStorage.setItem("monopoly-seat-key", key);
    }
    return key;
  });
  const currentPlayer = room?.players.find((p) => p.id === playerId);
  const active = room?.players.find((p) => p.id === room.currentPlayerId);
  const board = room?.board || [];
  const theme = THEMES.find((t) => t.id === room?.theme) || THEMES[0];
  const purchaseSpace = room?.pendingSpace ?? active?.position ?? 0;
  const purchaseDeed = board[purchaseSpace];
  const selectedDeed =
    selectedSpace === null ? undefined : board[selectedSpace];
  const selectedOwner =
    selectedSpace === null ? undefined : room?.owned?.[String(selectedSpace)];
  const selectedLevel =
    selectedSpace === null ? 0 : room?.buildings?.[String(selectedSpace)] || 0;
  const selectedMortgage =
    selectedSpace !== null && (room?.mortgaged || []).includes(selectedSpace);

  const roomCode = room?.code;
  const accountUid = user?.uid;
  useEffect(() => {
    if (!accountUid || !roomCode) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`${API}/api/rooms/${roomCode}/join`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(await authHeaders()),
          },
          body: JSON.stringify({
            playerId: getIdentity(),
            seatKey,
            name:
              localStorage.getItem("monopoly-name") ||
              auth.currentUser?.displayName ||
              "Player",
          }),
        });
        const value = await response.json();
        if (!response.ok) throw new Error(value.detail);
        if (active) {
          setSelfId(value.selfId);
          acceptRoom(value.room);
        }
      } catch (error) {
        if (active)
          setError(
            error instanceof Error
              ? error.message
              : "Could not link your seat.",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [accountUid, roomCode, seatKey, acceptRoom]);
  useEffect(() => {
    if (!roomCode || !authReady) return;
    let stopped = false,
      retry = 0,
      lastMessage = Date.now();
    let ws: WebSocket | null = null;
    let retryTimer = 0;
    const connect = () => {
      if (stopped) return;
      setConnected(false);
      const candidate = new WebSocket(`${WS}/ws/${roomCode}`);
      ws = candidate;
      socket.current = candidate;
      candidate.onopen = async () => {
        try {
          const idToken = auth.currentUser
            ? await auth.currentUser.getIdToken()
            : undefined;
          if (candidate.readyState === WebSocket.OPEN)
            candidate.send(
              JSON.stringify({
                type: "authenticate",
                playerId,
                seatKey,
                idToken,
              }),
            );
        } catch {
          candidate.close();
        }
      };
      candidate.onmessage = (event) => {
        if (stopped || ws !== candidate) return;
        lastMessage = Date.now();
        retry = 0;
        const packet = JSON.parse(event.data);
        if (packet.type === "state") {
          setConnected(true);
          acceptRoom(packet.room);
          setError("");
        }
        if (packet.type === "error") setError(packet.message);
      };
      candidate.onclose = (event) => {
        if (stopped || ws !== candidate) return;
        setConnected(false);
        if (event.code === 4401) {
          setError(
            "Sign in to restore your account seat, or rejoin from the original guest browser.",
          );
          return;
        }
        setError("Connection interrupted. Your seat is saved; reconnecting…");
        retryTimer = window.setTimeout(
          connect,
          Math.min(10000, 1500 * 2 ** retry++),
        );
      };
      candidate.onerror = () => candidate.close();
    };
    connect();
    const heartbeat = window.setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        if (Date.now() - lastMessage > 45000) ws.close();
        else ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 15000);
    const online = () => {
      if (ws?.readyState !== WebSocket.OPEN) {
        clearTimeout(retryTimer);
        connect();
      }
    };
    window.addEventListener("online", online);
    return () => {
      stopped = true;
      clearInterval(heartbeat);
      clearTimeout(retryTimer);
      window.removeEventListener("online", online);
      ws?.close();
      if (socket.current === ws) socket.current = null;
    };
  }, [roomCode, playerId, seatKey, accountUid, authReady, acceptRoom]);

  async function request(path: string, body?: unknown) {
    const headers = {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(await authHeaders()),
    };
    const response = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(payload.detail || "Could not reach the table.");
    return payload;
  }
  function storeRoom(result: { room: Room; selfId: string }) {
    setSelfId(result.selfId);
    setDraftName(
      result.room.players.find((p) => p.id === result.selfId)?.name || "",
    );
    setSettingsCash(result.room.settings?.startingCash || 1500);
    setSettingsTime(result.room.settings?.turnSeconds ?? 0);
    acceptRoom(result.room);
    setCode(result.room.code);
    localStorage.setItem("monopoly-last-room", result.room.code);
    history.replaceState({}, "", `?room=${result.room.code}`);
  }
  async function createRoom() {
    if (!name.trim()) {
      setError("Add a nickname to create your table.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      localStorage.setItem("monopoly-name", name.trim());
      const result = await request("/api/rooms", {
        playerId: getIdentity(),
        seatKey,
        name: name.trim(),
      });
      storeRoom(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create a table.");
    } finally {
      setBusy(false);
    }
  }
  async function joinRoom(joinCode = code) {
    if (!name.trim() && !auth.currentUser) {
      setError("Enter a nickname before joining.");
      return;
    }
    if (!joinCode.trim()) {
      setError("Enter a room code or open an invitation link.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      localStorage.setItem("monopoly-name", name.trim());
      const result = await request(
        `/api/rooms/${joinCode.trim().toUpperCase()}/join`,
        {
          playerId: getIdentity(),
          seatKey,
          name: name.trim() || auth.currentUser?.displayName || "Player",
        },
      );
      storeRoom(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join the table.");
    } finally {
      setBusy(false);
    }
  }
  function send(action: string, values: Record<string, unknown> = {}) {
    if (
      (motionBusy || room?.phase === "moving") &&
      [
        "roll",
        "buy",
        "decline",
        "end_turn",
        "build",
        "mortgage",
        "propose_trade",
      ].includes(action)
    )
      return;
    if (!socket.current || socket.current.readyState !== WebSocket.OPEN) {
      setError("Reconnecting to the table…");
      return;
    }
    socket.current.send(
      JSON.stringify({
        type: "action",
        action,
        requestId: crypto.randomUUID(),
        ...values,
      }),
    );
  }
  async function copyInvite() {
    const url = `${location.origin}${location.pathname}?room=${room?.code}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const resumeAttempted = useRef("");
  useEffect(() => {
    const invite = new URLSearchParams(location.search).get("room");
    if (!invite) return;
    const controller = new AbortController();
    fetch(`${API}/api/rooms/${encodeURIComponent(invite.toUpperCase())}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const value = await response.json();
        if (!response.ok) throw new Error(value.detail);
        setInviteInfo({
          code: value.room.code,
          status: value.room.status,
          theme: value.room.theme,
        });
        setInviteError("");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setInviteError(error.message);
      })
      .finally(() => setInviteLoading(false));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const invite = new URLSearchParams(location.search).get("room");
    if (!invite || !authReady || roomCode) return;
    const key = invite + ":" + (accountUid || "guest");
    const savedName =
      localStorage.getItem("monopoly-name") ||
      auth.currentUser?.displayName ||
      "";
    if (!savedName || resumeAttempted.current === key) return;
    resumeAttempted.current = key;
    const run = async () => {
      setBusy(true);
      try {
        const response = await fetch(
          `${API}/api/rooms/${encodeURIComponent(invite.toUpperCase())}/join`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(await authHeaders()),
            },
            body: JSON.stringify({
              playerId: getIdentity(),
              seatKey,
              name: savedName,
            }),
          },
        );
        const value = await response.json();
        if (!response.ok) throw new Error(value.detail);
        setSelfId(value.selfId);
        setDraftName(
          value.room.players.find((p: Player) => p.id === value.selfId)?.name ||
            savedName,
        );
        setSettingsCash(value.room.settings?.startingCash || 1500);
        setSettingsTime(value.room.settings?.turnSeconds ?? 0);
        acceptRoom(value.room);
        setCode(value.room.code);
        localStorage.setItem("monopoly-last-room", value.room.code);
        setError("");
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Could not restore your seat.",
        );
      } finally {
        setBusy(false);
      }
    };
    void run();
  }, [authReady, accountUid, roomCode, seatKey, acceptRoom]);

  const openTrade = (target = "") => {
    setTradePartner(target);
    setTradeModal(true);
    setPortfolioId(null);
  };
  const globalControls = (
    <div className="global-controls">
      <button onClick={() => setRulesOpen(true)}>Rules</button>
      <button
        onClick={() => setDark(!dark)}
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      >
        {dark ? "☀ Light" : "☾ Dark"}
      </button>
      <button onClick={() => setAccountOpen(true)}>
        {user ? "Account & stats" : "Sign in"}
      </button>
    </div>
  );
  const overlays = (
    <>
      {accountOpen && (
        <AccountPanel
          nickname={name}
          profile={profile}
          onClose={() => setAccountOpen(false)}
          onResume={(nextCode) => {
            setAccountOpen(false);
            setRoom(null);
            location.assign(`?room=${nextCode}`);
          }}
        />
      )}
      {rulesOpen && <Rules onClose={() => setRulesOpen(false)} />}{" "}
      {portfolioId && room && (
        <Portfolio
          player={room.players.find((p) => p.id === portfolioId)!}
          room={room}
          onClose={() => setPortfolioId(null)}
          canTrade={
            room.currentPlayerId === playerId &&
            room.phase !== "moving" &&
            !room.pendingTrade
          }
          onTrade={() => openTrade(portfolioId === playerId ? "" : portfolioId)}
        />
      )}{" "}
      {tradeModal && room && (
        <TradeBuilder
          room={room}
          selfId={playerId}
          targetId={tradePartner}
          onClose={() => setTradeModal(false)}
          serverError={error}
          onSend={(values) => send("propose_trade", values)}
        />
      )}{" "}
      {dealsOpen && room && (
        <Modal
          title="Deals at the table"
          onClose={() => setDealsOpen(false)}
          wide
        >
          {room.pendingTrade && (
            <>
              <h3>Current offer</h3>
              <TradeSummary trade={room.pendingTrade} room={room} />
            </>
          )}
          {!room.deals?.length && (
            <p className="muted">Accepted trades will appear here.</p>
          )}
          {room.deals
            ?.slice()
            .reverse()
            .map((deal, i) => (
              <section className="deal-history" key={i}>
                <span>Accepted trade</span>
                <TradeSummary trade={deal} room={room} />
              </section>
            ))}
        </Modal>
      )}
    </>
  );
  const secondsLeft = room?.turnDeadline
    ? Math.max(0, Math.ceil(room.turnDeadline - now / 1000))
    : null;
  const moving = room?.phase === "moving" || motionBusy;

  if (!room && new URLSearchParams(location.search).has("room"))
    return (
      <main className="invite-screen">
        <nav className="topbar">
          <a className="brand" href="/">
            M · MONOPOLY
          </a>
          {globalControls}
        </nav>
        <section className="invite-card">
          <div className="eyebrow">YOU’RE INVITED</div>
          <h1>Join table {code.toUpperCase()}</h1>
          {inviteLoading || !authReady ? (
            <p className="muted">Finding your table…</p>
          ) : inviteError ? (
            <p className="error-banner">{inviteError}</p>
          ) : (
            <>
              <p className="muted">
                {inviteInfo?.status === "lobby"
                  ? "Choose your match nickname and join your friends."
                  : "Match in progress. Restore your saved seat to continue."}
              </p>
              <label className="field-label">
                Match nickname
                <input
                  value={name}
                  maxLength={18}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && joinRoom()}
                  placeholder="Your name at the table"
                />
              </label>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => joinRoom()}
              >
                {busy ? "Restoring your seat…" : "Join this table →"}
              </button>
              <button
                className="secondary-action"
                onClick={() => setAccountOpen(true)}
              >
                {user
                  ? "Account & saved seats"
                  : "Sign in to recover a seat from another device"}
              </button>
            </>
          )}
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
        </section>
        {overlays}
      </main>
    );
  if (!room)
    return (
      <main className="landing-shell">
        <nav className="topbar">
          <a className="brand" href="/">
            <span className="brand-mark">M</span> MONOPOLY{" "}
            <span className="brand-lite">WORLD TOUR</span>
          </a>
          {globalControls}
          <span className="online-dot">
            <i /> PRIVATE TABLES
          </span>
        </nav>
        {overlays}
        <section className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <span>✦</span> THE WORLD IS YOUR BOARD
            </div>
            <h1>
              Big names.
              <br />
              <em>Bigger moves.</em>
            </h1>
            <p className="hero-lede">
              Buy the companies you love, build your empire, and see who can
              outplay the whole table.
            </p>
            <div className="home-card">
              <label htmlFor="nickname">YOUR NICKNAME</label>
              <input
                id="nickname"
                value={name}
                maxLength={18}
                placeholder="e.g. Alex"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && createRoom()}
              />
              <button
                className="primary-button"
                disabled={busy}
                onClick={createRoom}
              >
                {busy ? "CREATING…" : "＋  CREATE A PRIVATE TABLE"}
                <span>↗</span>
              </button>
              <div className="join-divider">
                <span>OR JOIN FRIENDS</span>
              </div>
              <div className="join-row">
                <input
                  aria-label="Room code"
                  value={code}
                  maxLength={6}
                  placeholder="ROOM CODE"
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && joinRoom()}
                />
                <button
                  className="join-button"
                  disabled={busy}
                  onClick={() => joinRoom()}
                >
                  JOIN TABLE <span>→</span>
                </button>
              </div>
              {error && <div className="error-banner">{error}</div>}
            </div>
            {localStorage.getItem("monopoly-last-room") && (
              <button
                className="secondary-action resume-button"
                onClick={() =>
                  location.assign(
                    `?room=${localStorage.getItem("monopoly-last-room")}`,
                  )
                }
              >
                Resume table {localStorage.getItem("monopoly-last-room")} →
              </button>
            )}
            <div className="feature-line">
              <span>♙ &nbsp;2–5 players</span>
              <span>⌁ &nbsp;Private invite link</span>
              <span>◷ &nbsp;Pick up anytime</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="sunburst">✦</div>
            <div className="floating-card card-yellow">
              <b>GO</b>
              <small>COLLECT $200</small>
            </div>
            <div className="floating-card card-pink">
              <span className="company-icon">N</span>
              <b>NETFLIX</b>
              <small>$220</small>
            </div>
            <div className="floating-card card-blue">
              <span className="company-icon">◉</span>
              <b>GOOGLE</b>
              <small>MAKE YOUR MOVE</small>
            </div>
            <div className="hero-token">🚀</div>
            <div className="dice dice-a">⚄</div>
            <div className="dice dice-b">⚂</div>
            <div className="art-caption">
              A little luck.
              <br />
              <strong>A lot of strategy.</strong>
            </div>
          </div>
        </section>
        <section className="how-strip">
          <div>
            <span className="step-number">01</span>
            <strong>Make a table</strong>
            <small>Set up your private game in seconds.</small>
          </div>
          <div>
            <span className="step-number">02</span>
            <strong>Send the link</strong>
            <small>Friends join from any device.</small>
          </div>
          <div>
            <span className="step-number">03</span>
            <strong>Own the board</strong>
            <small>Roll, trade, build. Make history.</small>
          </div>
        </section>
        <footer>
          YOUR FRIENDS. YOUR MOVES. YOUR EMPIRE. <span>✦</span>
        </footer>
      </main>
    );

  if (room.status === "lobby")
    return (
      <main className="lobby-shell">
        <nav className="topbar">
          <a className="brand" href="/">
            <span className="brand-mark">M</span> MONOPOLY{" "}
            <span className="brand-lite">WORLD TOUR</span>
          </a>
          {globalControls}
          <div className="room-pill">
            ROOM <b>{room.code}</b>
            <button onClick={copyInvite} aria-label="Copy invite link">
              {copied ? "COPIED ✓" : "COPY INVITE ↗"}
            </button>
          </div>
        </nav>
        {overlays}
        <section className="lobby-content">
          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          <div className="lobby-heading">
            <div className="eyebrow">PRIVATE GAME ROOM</div>
            <h1>
              Waiting on your
              <br />
              <em>next big move.</em>
            </h1>
            <p>Share the link. Pick your token. The world is almost yours.</p>
          </div>
          <div className="lobby-panel">
            <div className="panel-heading">
              <div>
                <b>PLAYERS</b>
                <small>{room.players.length} / 5 seats filled</small>
              </div>
              <div className="live-label">
                <i /> LIVE LOBBY
              </div>
            </div>
            <div className="seat-grid">
              {Array.from({ length: 5 }, (_, i) => {
                const p = room.players[i];
                return (
                  <div
                    className={`seat ${p ? "occupied" : "empty"} ${p?.id === playerId ? "you" : ""}`}
                    key={p?.id || i}
                  >
                    {p ? (
                      <>
                        <div
                          className="seat-token"
                          style={{
                            background: p.color,
                            borderRadius: "50%",
                            width: 44,
                            height: 44,
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          {p.token}
                        </div>
                        <div className="seat-name">
                          {p.name}
                          {p.id === playerId && <span> YOU</span>}
                        </div>
                        <div className="seat-state">
                          <i className={p.connected ? "connected" : ""} />
                          {p.connected ? "READY" : "RECONNECTING"}
                        </div>
                        {p.id === room.hostId && (
                          <span className="host-tag">HOST</span>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="seat-token ghost">＋</div>
                        <div className="seat-name">OPEN SEAT</div>
                        <div className="seat-state">SHARE INVITE TO JOIN</div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="lobby-customization">
              <label className="field-label">
                Your match nickname
                <div className="inline-field">
                  <input
                    aria-label="Lobby nickname"
                    maxLength={18}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                  />
                  <button
                    onClick={() => {
                      send("rename", { name: draftName });
                      setName(draftName);
                      localStorage.setItem("monopoly-name", draftName);
                    }}
                  >
                    Save name
                  </button>
                </div>
              </label>
              <div>
                <b className="field-caption">YOUR PAWN COLOR</b>
                <div className="color-picker">
                  {PAWN_COLORS.map((color) => (
                    <button
                      key={color}
                      title={COLOR_NAMES[color]}
                      aria-label={`Choose ${COLOR_NAMES[color]} pawn`}
                      aria-pressed={currentPlayer?.color === color}
                      disabled={room.players.some(
                        (p) => p.id !== playerId && p.color === color,
                      )}
                      style={{ background: color }}
                      onClick={() => send("choose_color", { color })}
                    >
                      {currentPlayer?.color === color ? "✓" : ""}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="token-pick">
              <div>
                <b>CHOOSE YOUR TOKEN</b>
                <small>Make it yours before the game starts</small>
              </div>
              <div className="token-options">
                {TOKEN_LIST.map((t) => (
                  <button
                    key={t}
                    className={currentPlayer?.token === t ? "selected" : ""}
                    onClick={() => send("choose_token", { token: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="theme-picker">
              <div className="theme-picker-heading">
                <b>CHOOSE YOUR BOARD</b>
                <span>
                  {playerId === room.hostId
                    ? "Your table, your world"
                    : "The host chooses the board"}
                </span>
              </div>
              <div className="theme-options">
                {THEMES.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    className={`theme-option ${theme.id === option.id ? "chosen-theme" : ""}`}
                    disabled={playerId !== room.hostId}
                    aria-pressed={theme.id === option.id}
                    onClick={() => send("choose_theme", { theme: option.id })}
                  >
                    <span className="theme-icon">{option.icon}</span>
                    <b>{option.name}</b>
                    <small>{option.description}</small>
                    <span className="theme-swatch">
                      {Object.values(GROUP_COLORS).map((color) => (
                        <i key={color} style={{ background: color }} />
                      ))}
                    </span>
                    {theme.id === option.id && (
                      <span className="theme-check">✓ SELECTED</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <div className="lobby-settings">
              <div>
                <b className="field-caption">MATCH SETTINGS</b>
                <small>
                  {playerId === room.hostId
                    ? "Host controls"
                    : "Set by the host"}
                </small>
              </div>
              <label className="field-label">
                Starting cash
                <input
                  aria-label="Starting money"
                  type="number"
                  min={500}
                  max={10000}
                  step={100}
                  value={
                    playerId === room.hostId
                      ? settingsCash
                      : room.settings?.startingCash || 1500
                  }
                  disabled={playerId !== room.hostId}
                  onChange={(e) => setSettingsCash(Number(e.target.value))}
                />
              </label>
              <label className="field-label">
                Time per turn
                <select
                  aria-label="Turn timer"
                  value={
                    playerId === room.hostId
                      ? settingsTime
                      : (room.settings?.turnSeconds ?? 0)
                  }
                  disabled={playerId !== room.hostId}
                  onChange={(e) => setSettingsTime(Number(e.target.value))}
                >
                  {[0, 30, 60, 90, 120, 180, 300].map((s) => (
                    <option value={s} key={s}>
                      {s ? `${s} seconds` : "Unlimited"}
                    </option>
                  ))}
                </select>
              </label>
              {playerId === room.hostId && (
                <button
                  className="secondary-action"
                  onClick={() =>
                    send("settings", {
                      startingCash: settingsCash,
                      turnSeconds: settingsTime,
                    })
                  }
                >
                  Apply settings
                </button>
              )}
              <small>
                Saved: ${room.settings?.startingCash || 1500} ·{" "}
                {room.settings?.turnSeconds
                  ? `${room.settings.turnSeconds}s turns`
                  : "Unlimited turns"}
              </small>
            </div>
            <div className="lobby-footer">
              <span>
                ✦ &nbsp;
                {room.players.length < 2
                  ? "Invite at least one friend to start."
                  : "Your table is ready when you are."}
              </span>
              <button
                className="primary-button start-button"
                disabled={playerId !== room.hostId || room.players.length < 2}
                onClick={() => send("start")}
              >
                {playerId === room.hostId
                  ? "START THE GAME"
                  : "WAITING FOR HOST"}{" "}
                <span>→</span>
              </button>
            </div>
          </div>
          <div className="invite-nudge">
            ✉ &nbsp;Friends can join from a phone, tablet, or computer.
          </div>
        </section>
      </main>
    );

  return (
    <main
      className={`game-shell ${expanded ? "board-focused" : ""} ${motionBusy ? "game-in-motion" : ""}`}
    >
      <header className="game-topbar">
        <a className="brand" href="/">
          <span className="brand-mark">M</span> MONOPOLY{" "}
          <span className="brand-lite">WORLD TOUR</span>
        </a>
        <div className="game-room-badge">
          <i /> ROOM {room.code}
        </div>
        {globalControls}
        <button className="subtle-button" onClick={copyInvite}>
          {copied ? "COPIED ✓" : "INVITE FRIENDS ↗"}
        </button>
      </header>
      {overlays}
      {!connected && (
        <div className="connection-banner" role="status">
          Your seat is reserved. {error || "Connecting to your table…"}{" "}
          <button onClick={() => void joinRoom(room.code)}>Rejoin table</button>
        </div>
      )}
      {error && connected && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
      <section className="game-layout">
        <aside className="player-rail">
          <div className="section-kicker">
            THE TABLE{" "}
            <span>
              {room.players.filter((p) => !p.bankrupt).length} PLAYERS
            </span>
          </div>
          <div className="table-roster">
            <table className="players-table">
              <thead>
                <tr>
                  <th scope="col">PLAYER</th>
                  <th scope="col">CASH</th>
                  <th scope="col">TIMER</th>
                </tr>
              </thead>
              <tbody>
                {room.players.map((p, i) => {
                  const isPlaying =
                    p.id === room.currentPlayerId && !p.bankrupt;
                  const paused = room.phase === "debt";
                  const remaining =
                    secondsLeft === null
                      ? "∞"
                      : `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
                  return (
                    <tr
                      key={p.id}
                      className={`${isPlaying ? "playing-row" : ""} ${p.bankrupt ? "eliminated" : ""}`}
                      style={
                        {
                          "--player-color":
                            p.color || PLAYER_COLORS[i % PLAYER_COLORS.length],
                        } as React.CSSProperties
                      }
                    >
                      <td>
                        <button
                          className="roster-player"
                          disabled={moving}
                          onClick={() => setPortfolioId(p.id)}
                          aria-label={`View ${p.name}'s portfolio`}
                        >
                          <span className="roster-token">
                            {p.token}
                            <i>{i + 1}</i>
                          </span>
                          <span className="roster-name">
                            <b>
                              {p.name}
                              {p.id === playerId ? " (you)" : ""}
                            </b>
                            <small
                              className={isPlaying ? "playing-status" : ""}
                            >
                              {p.bankrupt
                                ? "OUT"
                                : isPlaying
                                  ? p.connected
                                    ? room.phase === "auction"
                                      ? "● BIDDING"
                                      : "● PLAYING"
                                    : "● TURN · OFFLINE"
                                  : p.connected
                                    ? "Waiting"
                                    : "Offline · Seat saved"}
                            </small>
                          </span>
                        </button>
                      </td>
                      <td>
                        <AnimatedCash amount={p.cash} />
                        <small className="roster-assets">
                          {p.properties.length} deeds
                        </small>
                      </td>
                      <td
                        className={`roster-timer ${isPlaying && secondsLeft !== null && secondsLeft < 15 ? "urgent" : ""}`}
                      >
                        <span
                          aria-label={
                            isPlaying
                              ? paused
                                ? "Timer paused"
                                : secondsLeft === null
                                  ? "Unlimited turn"
                                  : `${secondsLeft} seconds remaining`
                              : "Waiting for turn"
                          }
                        >
                          {isPlaying
                            ? paused
                              ? "Paused"
                              : moving
                                ? "Moving"
                                : remaining
                            : "—"}
                        </span>
                        {isPlaying && (
                          <div
                            className={`timer-track ${moving || paused ? "timer-paused" : ""}`}
                          >
                            <i
                              style={{
                                width:
                                  secondsLeft === null
                                    ? "100%"
                                    : `${Math.max(0, Math.min(100, (secondsLeft / (room.settings?.turnSeconds || 120)) * 100))}%`,
                              }}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="turn-card">
            <div className="section-kicker">TURN CONTROLS</div>
            <div className="turn-name">
              {room.phase === "auction"
                ? active?.id === playerId
                  ? "Your auction bid"
                  : `${active?.name || "Player"} is bidding`
                : active?.id === playerId
                  ? "Your turn to move"
                  : `${active?.name || "Waiting"}'s turn`}
            </div>
            <div className="dice-row">
              <Dice values={room.dice} rolling={rolling} />
              <small>
                {rolling
                  ? "ROLLING…"
                  : room.dice
                    ? `TOTAL ${room.dice.reduce((a, b) => a + b, 0)}`
                    : "ROLL THE DICE"}
              </small>
            </div>
            {room.currentPlayerId === playerId &&
            room.phase === "roll" &&
            active?.jailed ? (
              <div className="jail-actions">
                <button onClick={() => send("pay_jail")}>PAY $50 BAIL</button>
                <button onClick={() => send("roll")}>ROLL FOR DOUBLES</button>
                {(active?.getOutCards || 0) > 0 && (
                  <button onClick={() => send("use_jail_card")}>
                    USE JAIL CARD
                  </button>
                )}
              </div>
            ) : (
              room.currentPlayerId === playerId &&
              room.phase === "roll" && (
                <button
                  className="primary-button roll-button"
                  disabled={moving}
                  onClick={() => send("roll")}
                >
                  🎲 &nbsp; ROLL DICE
                </button>
              )
            )}
            {room.currentPlayerId === playerId && room.phase === "end" && (
              <p className="muted" role="status">
                The next turn starts automatically.
              </p>
            )}
          </div>
          <button
            className="primary-button trade-entry"
            disabled={
              moving ||
              !["roll", "end", "debt"].includes(room.phase) ||
              !!room.pendingTrade ||
              currentPlayer?.bankrupt
            }
            onClick={() => openTrade()}
          >
            ⇄ Make a trade
          </button>
          <button className="text-button" onClick={() => setDealsOpen(true)}>
            View table deals
          </button>
        </aside>
        <div className="board-stage">
          <div className="board-toolbar">
            <div>
              <span>{theme.icon}</span>
              <b>{theme.name}</b>
              <small>Tap any property to inspect</small>
            </div>
            <div className="board-size-controls">
              <button
                type="button"
                aria-label="Zoom out board"
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, z - 0.2))}
              >
                −
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in board"
                disabled={zoom >= 1.6}
                onClick={() => setZoom((z) => Math.min(1.6, z + 0.2))}
              >
                +
              </button>
              <button type="button" onClick={() => setExpanded(!expanded)}>
                {expanded ? "↙ Compact" : "⛶ Expand"}
              </button>
            </div>
          </div>
          <div
            className="board-viewport"
            tabIndex={0}
            aria-label="Game board. Scroll to explore when zoomed."
          >
            <div className="board-wrap" style={{ width: `${zoom * 100}%` }}>
              <div className="board">
                <div className="board-center">
                  <div className="center-topline">
                    THE WORLD IS YOURS TO OWN
                  </div>
                  <div className="center-title">
                    MONOPOLY<span>{theme.title}</span>
                  </div>
                  <div className="center-dice">
                    <Dice values={room.dice} rolling={rolling} large />
                    <span aria-live="polite">
                      {rolling
                        ? `${active?.name || "Player"} is rolling…`
                        : motionBusy
                          ? "Making a move…"
                          : room.dice
                            ? `${room.dice[0] + room.dice[1]} spaces`
                            : "Ready to roll"}
                    </span>
                  </div>
                  {purchase && (
                    <div
                      className="purchase-celebration"
                      key={purchase.id}
                      role="status"
                    >
                      <span>✦</span>
                      <b>{board[purchase.space ?? 0]?.name}</b>
                      <small>
                        Acquired by{" "}
                        {
                          room.players.find((p) => p.id === purchase.playerId)
                            ?.name
                        }
                      </small>
                      <div className="purchase-sparks">
                        {Array.from({ length: 12 }, (_, i) => (
                          <i
                            key={i}
                            style={
                              {
                                "--spark-angle": `${i * 30}deg`,
                                "--spark-color": PLAYER_COLORS[i % 5],
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  <AuctionNotice room={room} playerId={playerId} send={send} />
                  <section
                    className="live-table-feed"
                    aria-label="Live game activity"
                  >
                    <div className="feed-header">
                      <b>LIVE AT THE TABLE</b>
                      <button onClick={() => setDealsOpen(true)}>
                        Deals {room.pendingTrade ? "· Offer pending" : ""} ↗
                      </button>
                    </div>
                    <div className="feed-latest" aria-live="polite">
                      {room.lastAction || "Your table is ready."}
                    </div>
                    <details open>
                      <summary>Recent activity</summary>
                      <div className="feed-history">
                        {room.log
                          .slice(-20)
                          .reverse()
                          .map((line, i) => (
                            <p key={i}>{line}</p>
                          ))}
                      </div>
                    </details>
                    {room.pendingTrade && (
                      <div className="pending-table-deal">
                        <TradeSummary trade={room.pendingTrade} room={room} />
                        {room.pendingTrade.fromId === playerId && (
                          <button
                            className="text-button"
                            onClick={() => send("cancel_trade")}
                          >
                            Withdraw offer
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                </div>
                {board.map((space, i) => (
                  <BoardTile
                    key={i}
                    space={space}
                    index={i}
                    owned={room.owned || {}}
                    current={moving ? undefined : room.currentPlayerId}
                    selected={selectedSpace === i}
                    buildings={room.buildings?.[String(i)] || 0}
                    mortgaged={(room.mortgaged || []).includes(i)}
                    purchased={purchase?.space === i}
                    players={room.players}
                    onSelect={() => setSelectedSpace(i)}
                  />
                ))}
                <div className="pawn-layer">
                  {room.players.map((player, index) => (
                    <Pawn
                      key={player.id}
                      player={player}
                      index={index}
                      current={player.id === room.currentPlayerId}
                      event={room.lastEvent}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="board-scroll-hint">
            Swipe or scroll to explore · All property names face you
          </div>
        </div>
        <aside className="action-rail">
          <div className="action-panel">
            <div className="action-heading">
              <span className="section-kicker">YOUR MOVE</span>
              <span className="turn-status">
                <i />
                {room.currentPlayerId === playerId ? "YOU" : "WATCHING"}
              </span>
            </div>
            {moving ? (
              <div className="empty-action">
                <div>🎲</div>
                <h2>{rolling ? "Rolling the dice…" : "On the move…"}</h2>
                <p>The landing is revealed when the pawn reaches its space.</p>
              </div>
            ) : room.phase === "auction" && room.auction ? (
              <AuctionPanel
                key={room.auction.id || room.auction.space}
                room={room}
                playerId={playerId}
                send={send}
              />
            ) : room.phase === "debt" &&
              room.debt?.payerId === playerId &&
              selectedSpace === null ? (
              <div className="trade-response">
                <span className="section-kicker">OUTSTANDING DEBT</span>
                <h2>You owe ${room.debt.amount}.</h2>
                <p>
                  {room.debt.reason}. Sell buildings or mortgage companies to
                  raise cash, then settle this amount.
                </p>
                <button
                  disabled={currentPlayer!.cash < room.debt.amount}
                  onClick={() => send("settle_debt")}
                >
                  SETTLE DEBT
                </button>
                <button onClick={() => send("declare_bankruptcy")}>
                  DECLARE BANKRUPTCY
                </button>
              </div>
            ) : room.pendingTrade?.toId === playerId ? (
              <div className="trade-response">
                <span className="section-kicker">TRADE OFFER FOR YOU</span>
                <TradeSummary trade={room.pendingTrade} room={room} />
                <button onClick={() => send("accept_trade")}>
                  Accept this offer
                </button>
                <button onClick={() => send("reject_trade")}>Decline</button>
                <button
                  onClick={() => {
                    send("reject_trade");
                    openTrade(room.pendingTrade!.fromId);
                  }}
                >
                  Decline & make a counteroffer
                </button>
              </div>
            ) : selectedDeed &&
              selectedOwner === playerId &&
              room.currentPlayerId === playerId &&
              (room.phase === "end" ||
                room.phase === "roll" ||
                room.phase === "debt") ? (
              <>
                <div className="deed-summary">
                  <span className="section-kicker">PROPERTY DETAILS</span>
                  <h2>{selectedDeed.name}</h2>
                  <p>
                    {selectedLevel === 5 ? "HOTEL" : `${selectedLevel} HOUSES`}
                    {selectedMortgage ? " · MORTGAGED" : ""}
                  </p>
                </div>
                <div className="estate-actions">
                  {selectedDeed.type === "company" && (
                    <>
                      <button
                        onClick={() => send("build", { space: selectedSpace })}
                      >
                        BUILD HOUSE
                      </button>
                      <button
                        onClick={() =>
                          send("sell_building", { space: selectedSpace })
                        }
                      >
                        SELL BUILDING
                      </button>
                    </>
                  )}
                  <button
                    onClick={() =>
                      send(selectedMortgage ? "unmortgage" : "mortgage", {
                        space: selectedSpace,
                      })
                    }
                  >
                    {selectedMortgage ? "UNMORTGAGE" : "MORTGAGE"}
                  </button>
                </div>
                <button
                  className="secondary-action"
                  onClick={() => openTrade()}
                >
                  ⇄ Open trade builder
                </button>
                <button
                  className="text-button"
                  onClick={() => setSelectedSpace(null)}
                >
                  Close property details
                </button>
              </>
            ) : room.phase === "buy" && room.currentPlayerId === playerId ? (
              <>
                <div className="action-company">
                  <span
                    className="action-company-mark"
                    style={{
                      background: purchaseDeed?.color || "#f5c842",
                    }}
                  >
                    ✦
                  </span>
                  <div>
                    <small>UNOWNED PROPERTY</small>
                    <b>{purchaseDeed?.name || "Unclaimed property"}</b>
                  </div>
                </div>
                <p className="action-copy">
                  Base rent {purchaseDeed ? rentText(purchaseDeed) : "—"}
                  {purchaseDeed?.buildCost
                    ? ` · Houses $${purchaseDeed.buildCost} each`
                    : ""}
                  .
                </p>
                <button
                  className="text-button"
                  onClick={() => setSelectedSpace(purchaseSpace)}
                >
                  View full property card
                </button>
                <div className="price-line">
                  <span>BUY IT FOR</span>
                  <b>{money(purchaseDeed?.price || 0)}</b>
                </div>
                <button
                  className="primary-button action-button"
                  disabled={moving}
                  onClick={() => send("buy")}
                >
                  BUY {theme.singular.toUpperCase()} <span>→</span>
                </button>
                <button className="text-button" onClick={() => send("decline")}>
                  Pass and start an auction
                </button>
              </>
            ) : (
              <>
                <div className="empty-action">
                  <div>🎲</div>
                  <h2>
                    {room.phase === "roll"
                      ? "Ready when you are."
                      : "The table is in motion."}
                  </h2>
                  <p>
                    {room.phase === "roll"
                      ? "Roll the dice to move around the board."
                      : "Watch the action unfold and plan your next move."}
                  </p>
                </div>
              </>
            )}
          </div>
          {selectedDeed && !moving && (
            <>
              <PropertyCard
                space={selectedDeed}
                level={selectedLevel}
                mortgaged={selectedMortgage}
                owner={room.players.find((p) => p.id === selectedOwner)?.name}
              />
              {!selectedDeed.price && (
                <div className="inspection-panel">
                  <h3>{selectedDeed.name}</h3>
                  <p className="muted">Public board space</p>
                </div>
              )}
              <button
                className="text-button"
                onClick={() => setSelectedSpace(null)}
              >
                Close details
              </button>
            </>
          )}
          <div className="rules-note">
            CLASSIC BOARD <span>·</span> CORE RULES
          </div>
        </aside>
      </section>
      {room.phase === "done" && (
        <div className="winner-banner">
          🏆 &nbsp;{room.lastAction || "The game is over."}
        </div>
      )}
    </main>
  );
}

function BoardTile({
  space,
  index,
  players,
  owned,
  current,
  selected,
  onSelect,
  buildings,
  mortgaged,
  purchased,
}: {
  space: Space;
  index: number;
  players: Player[];
  owned: Record<string, string>;
  current?: string | null;
  selected: boolean;
  onSelect: () => void;
  buildings: number;
  mortgaged: boolean;
  purchased: boolean;
}) {
  const corner = index % 10 === 0;
  const owner = players.find((p) => p.id === owned[String(index)]);
  const color = GROUP_COLORS[space.group || ""] || space.color || "#e5dfcf";
  const { row, col } = gridPosition(index);
  const property = ["company", "railroad", "utility"].includes(space.type);
  return (
    <button
      type="button"
      className={`tile ${corner ? "corner" : "edge"} ${col === 1 || col === 11 ? "side-tile" : "horizontal-tile"} ${buildings ? "developed-tile" : ""} ${property ? "property-tile" : "special-tile"} ${selected ? "selected-tile" : ""} ${mortgaged ? "mortgaged-tile" : ""} ${purchased ? "purchased-tile" : ""} ${players.some((p) => p.id === current && p.position === index) ? "active-tile" : ""}`}
      style={
        {
          "--tile-color": color,
          gridRow: row,
          gridColumn: col,
        } as React.CSSProperties
      }
      onClick={onSelect}
      aria-label={`${space.name}${space.price && !owner ? `, price $${space.price}` : ""}${owner ? `, owned by ${owner.name}, rent ${rentText(space)}` : ""}${buildings ? (buildings === 5 ? ", 1 hotel" : `, ${buildings} houses`) : ""}`}
      aria-pressed={selected}
    >
      {space.type === "company" && (
        <div className="tile-band" aria-label={`${space.group} color group`} />
      )}
      <div className="tile-content">
        <span className={property ? "tile-mark" : "special-icon"}>
          {COMPANY_MARKS[space.name] || space.icon || "✦"}
        </span>
        <b className={property ? "tile-name" : "special-name"}>
          {space.name === "Starbucks" ? (
            <>
              Star
              <wbr />
              bucks
            </>
          ) : space.name === "McDonald’s" ? (
            <>
              Mc
              <wbr />
              Donald’s
            </>
          ) : (
            space.name
          )}
        </b>
        {property && (
          <span
            className={`tile-amount ${owner ? "tile-rent" : "tile-value"} ${mortgaged ? "rent-disabled" : ""}`}
          >
            {owner
              ? mortgaged
                ? "No rent"
                : `Rent ${rentText(space)}`
              : money(space.price || 0)}
          </span>
        )}
        {buildings > 0 && (
          <Buildings className="tile-buildings" level={buildings} />
        )}
        {mortgaged && <span className="tile-mortgage">MORTGAGED</span>}
      </div>
      {owner && (
        <span
          className="ownership-strip"
          style={
            {
              "--owner-color":
                owner.color ||
                PLAYER_COLORS[players.indexOf(owner) % PLAYER_COLORS.length],
            } as React.CSSProperties
          }
          title={`Owned by ${owner.name}`}
        >
          <span className="ownership-label">
            <i>{players.indexOf(owner) + 1}</i>
            {owner.name}
          </span>
        </span>
      )}
    </button>
  );
}

function AnimatedCash({ amount }: { amount: number }) {
  const [display, setDisplay] = useState(amount);
  const previous = useRef(amount);
  useEffect(() => {
    const start = previous.current;
    previous.current = amount;
    let frame = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / 650);
      setDisplay(
        Math.round(start + (amount - start) * (1 - (1 - progress) ** 3)),
      );
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [amount]);
  return (
    <strong
      key={amount}
      className="cash cash-updated"
      aria-label={`Balance $${amount}`}
    >
      ${display.toLocaleString()}
    </strong>
  );
}

export default App;
