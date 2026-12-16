import { memo, useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { User } from "firebase/auth";
import { auth, authHeaders } from "./auth";
import { AccountPanel } from "./AccountPanel";
import { DEFAULT_STARTING_CASH, GO_SALARY, JAIL_BAIL, money } from "./economy";
import {
  Modal,
  AuctionPanel,
  DebtPanel,
  DeedCard,
  Rules,
  Portfolio,
  TradeBuilder,
  TradeSummary,
  LiveTradeOffer,
} from "./GamePanels";
import { GameLog } from "./GameLog";
import { DrawnCard } from "./DrawnCard";
import { CircuitOutline } from "./CircuitOutline";
import { AtlasLettering } from "./AtlasLettering";
import { AtlasArt, AtlasMap } from "./AtlasArt";
import { BoardSymbol, PaddockIcon } from "./BoardSymbol";
import { CompanyLogo, CompanyLogoDefinitions } from "./CompanyLogo";
import { COMPANY_LOGOS } from "./companyLogos";
import { rentLabel } from "./propertyRent";
import { SpecialSpaceMark } from "./SpecialSpaceMark";
import { ExchangeChart } from "./ExchangeChart";
import { specialSpaceKind, propertySymbolFor } from "./boardSymbols";
import { LANDMARKS, landmarkPhotoUrl } from "./landmarks";
import f1StraightDay from "./board-materials/f1-straight-day.jpg";
import f1StraightNight from "./board-materials/f1-straight-night.jpg";
import "./experience.css";
import "./App.css";
import "./board.css";
import "./tableTheme.css";
import "./tableMotion.css";
import "./placeArt.css";
import "./boardWorlds.css";
import "./lobby.css";
import "./gameLayout.css";
import { Dice } from "./Dice";
import { Pawn, TileMoment } from "./gameMotion";
import { playTableSound, setTableSound, unlockTableSound } from "./tableSounds";
import { useDeadlineClock } from "./useDeadlineClock";
import {
  displayPlayerColor,
  END_TRACK,
  movementLead,
  ROLL_MS,
  rollPlaybackDelay,
  shouldAnimateRoll,
  movementStepMs,
  gridPosition,
  movementSteps,
  isMovementEvent,
} from "./motion";
import type { GameEvent } from "./gameMotion";

import { THEMES, GROUP_COLORS, tradeStatusLabel } from "./types";
import type { Room, Player, Space, Profile, ThemeId, Trade, TradeAction } from "./types";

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
  "#29bed0": "Lime",
  "#8794a7": "Silver",
};
function getIdentity() {
  let id = localStorage.getItem("monopoly-player-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("monopoly-player-id", id);
  }
  return id;
}
function clearSavedRoom(code: string) {
  if (localStorage.getItem("monopoly-last-room") === code) {
    localStorage.removeItem("monopoly-last-room");
  }
}

function App() {
  const [room, setRoom] = useState<Room | null>(null);
  const [selfId, setSelfId] = useState(getIdentity);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [quitMode, setQuitMode] = useState<"home" | "spectate" | null>(null);
  const [quitPending, setQuitPending] = useState(false);
  const leaveAfterQuit = useRef(false);
  const [portfolioId, setPortfolioId] = useState<string | null>(null);
  const [tradeModal, setTradeModal] = useState(false);
  const [tradePartner, setTradePartner] = useState("");
  const [tradeCounter, setTradeCounter] = useState<Trade | null>(null);
  const [dealsOpen, setDealsOpen] = useState(false);
  const [connected, setConnected] = useState(false);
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
  const [settingsCash, setSettingsCash] = useState(DEFAULT_STARTING_CASH);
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
  const [sound, setSound] = useState(() => localStorage.getItem("monopoly-table-sound") !== "off");
  useEffect(() => {
    setTableSound(sound);
    localStorage.setItem("monopoly-table-sound", sound ? "on" : "off");
  }, [sound]);
  useEffect(() => {
    const unlock = () => unlockTableSound();
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);
  const [rolling, setRolling] = useState(false);
  const [rollPending, setRollPending] = useState(false);
  const pendingRoll = useRef(false);
  const [dicePlayback, setDicePlayback] = useState<{ id: string; previous?: number[] | null; delay: number } | null>(null);
  const previousDice = useRef<Room["dice"]>(null);
  const [motionBusy, setMotionBusy] = useState(false);
  const [purchase, setPurchase] = useState<GameEvent | null>(null);
  const [landing, setLanding] = useState<GameEvent | null>(null);
  const purchaseTimer = useRef(0);
  const seenRoom = useRef("");
  const acceptRoom = useCallback((next: Room) => {
    if (next.phase !== "roll" || next.currentPlayerId !== selfId) {
      pendingRoll.current = false;
      setRollPending(false);
    }
    const priorDice = previousDice.current;
    previousDice.current = next.dice;
    setRoom((previous) => previous?.code === next.code && previous.theme === next.theme
      && previous.status === "playing" && next.status === "playing"
      ? { ...next, board: previous.board ?? next.board }
      : next);
    if (seenRoom.current !== next.code) {
      motionTimers.current.forEach(clearTimeout);
      motionTimers.current = [];
      clearTimeout(purchaseTimer.current);
      setPurchase(null);
      setLanding(null);
      setDicePlayback(null);
      setRolling(false);
      setMotionBusy(false);
      seenRoom.current = next.code;
      seenEvent.current = next.lastEvent?.id || "";
      return;
    }
    const event = next.lastEvent;
    if (!event || seenEvent.current === event.id) return;
    seenEvent.current = event.id;
    motionTimers.current.forEach(clearTimeout);
    motionTimers.current = [];
    setRolling(false);
    setDicePlayback(null);
    setMotionBusy(false);
    setLanding(null);
    if (isMovementEvent(event.kind)) {
      const lead = movementLead(event);
      const stepMs = movementStepMs(event);
      const receivedAt = Date.now();
      const showRoll = !document.hidden && shouldAnimateRoll(event, next.phase, receivedAt);
      const playbackDelay = showRoll ? rollPlaybackDelay(event, receivedAt) : 0;
      clearTimeout(purchaseTimer.current);
      setPurchase(null);
      const remaining = Math.max(
        0,
        (event.revealAt !== undefined ? event.revealAt * 1000 - receivedAt :
          lead + movementSteps(event) * stepMs) + playbackDelay,
      );
      if (showRoll) {
        setDicePlayback({ id: event.id, previous: priorDice, delay: playbackDelay });
        setRolling(true);
        playTableSound("roll");
        motionTimers.current.push(window.setTimeout(() => setRolling(false), ROLL_MS));
      }
      setMotionBusy(remaining > 0);
      const elapsed = receivedAt - (event.startedAt ?? receivedAt / 1000) * 1000;
      for (let step = 0; step < movementSteps(event); step++) {
        const delay = lead + playbackDelay + (step + .72) * stepMs - elapsed;
        if (delay > 0 && delay < remaining) {
          const playAt = Date.now() + delay;
          motionTimers.current.push(window.setTimeout(() => {
            if (Date.now() - playAt < stepMs) playTableSound("step");
          }, delay));
        }
      }
      if (remaining > 0) {
        motionTimers.current.push(window.setTimeout(() => {
          setMotionBusy(false);
          if (movementSteps(event) > 0) {
            setLanding(event);
            playTableSound("land");
          }
        }, remaining + 36));
        motionTimers.current.push(window.setTimeout(() => setLanding(null), remaining + 980));
      }
    }
    if (event.kind === "propose_trade" && event.playerId === selfId) setTradeModal(false);
    if (event.kind === "buy") {
      setPurchase(event);
      playTableSound("purchase");
      clearTimeout(purchaseTimer.current);
      purchaseTimer.current = window.setTimeout(() => setPurchase(null), 2850);
    }
  }, [selfId]);
  useEffect(() => () => {
    motionTimers.current.forEach(clearTimeout);
    clearTimeout(purchaseTimer.current);
  }, []);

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
  const selectBoardSpace = useCallback((index: number) => {
    setError("");
    setSelectedSpace(index);
  }, []);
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
  const purchaseLogo = theme.id === "companies" && purchaseDeed && COMPANY_LOGOS[purchaseDeed.name];
  const roomCode = room?.code;
  useEffect(() => {
    if (!roomCode || !currentPlayer?.quit) return;
    clearSavedRoom(roomCode);
    if (leaveAfterQuit.current) location.assign("/");
  }, [currentPlayer?.quit, roomCode]);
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
        if (packet.type === "error") {
          pendingRoll.current = false;
          setRollPending(false);
          setError(packet.message);
          leaveAfterQuit.current = false;
          setQuitPending(false);
        }
      };
      candidate.onclose = (event) => {
        if (stopped || ws !== candidate) return;
        setConnected(false);
        pendingRoll.current = false;
        setRollPending(false);
        setQuitPending(false);
        if (event.code === 4403 || event.code === 4404) {
          stopped = true;
          clearSavedRoom(roomCode);
          history.replaceState({}, "", location.pathname);
          setRoom(null);
          setCode("");
          setInviteInfo(null);
          setInviteError("");
          setInviteLoading(false);
          setError(event.code === 4403 ? "The host removed you from this table." : "This table has expired.");
          return;
        }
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
    setSettingsCash(result.room.settings?.startingCash ?? DEFAULT_STARTING_CASH);
    setSettingsTime(result.room.settings?.turnSeconds ?? 0);
    acceptRoom(result.room);
    setCode(result.room.code);
    if (!result.room.players.find((p) => p.id === result.selfId)?.quit) {
      localStorage.setItem("monopoly-last-room", result.room.code);
    }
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
      return false;
    if (!socket.current || socket.current.readyState !== WebSocket.OPEN) {
      setError("Reconnecting to the table…");
      return false;
    }
    socket.current.send(
      JSON.stringify({
        type: "action",
        action,
        requestId: crypto.randomUUID(),
        ...values,
      }),
    );
    return true;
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
        if (response.status === 404) clearSavedRoom(invite.toUpperCase());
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
        if (response.status === 403 || response.status === 404) clearSavedRoom(invite.toUpperCase());
        if (!response.ok) throw new Error(value.detail);
        setSelfId(value.selfId);
        setDraftName(
          value.room.players.find((p: Player) => p.id === value.selfId)?.name ||
            savedName,
        );
        setSettingsCash(value.room.settings?.startingCash ?? DEFAULT_STARTING_CASH);
        setSettingsTime(value.room.settings?.turnSeconds ?? 0);
        acceptRoom(value.room);
        setCode(value.room.code);
        if (!value.room.players.find((p: Player) => p.id === value.selfId)?.quit) {
          localStorage.setItem("monopoly-last-room", value.room.code);
        }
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

  const openTrade = (target = "", counter: Trade | null = null) => {
    setTradePartner(target);
    setTradeCounter(counter);
    setDealsOpen(false);
    setTradeModal(true);
    setPortfolioId(null);
    setSelectedSpace(null);
  };
  const actOnTrade = (action: TradeAction, trade: Trade) => {
    if (action === "counter") openTrade(trade.fromId, trade);
    else send(action, { tradeId: trade.id });
  };
  const rulesButton = <button type="button" onClick={() => setRulesOpen(true)}>Rules</button>;
  const accountButton = <button type="button" onClick={() => setAccountOpen(true)}>
    {user ? "Account & stats" : "Sign in"}
  </button>;
  const themeLabel = dark ? "Switch to light mode" : "Switch to dark mode";
  const toggleTheme = () => setDark((wasDark) => !wasDark);
  const globalControls = (
    <div className="global-controls">
      {rulesButton}
      <button type="button" onClick={toggleTheme} aria-label={themeLabel}>{dark ? "☀ Light" : "☾ Dark"}</button>
      {accountButton}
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
            !currentPlayer?.bankrupt &&
            room.currentPlayerId === playerId &&
            room.phase !== "moving" &&
            !room.pendingTrade
          }
          onTrade={() => openTrade(portfolioId === playerId ? "" : portfolioId)}
          onSelectProperty={portfolioId === playerId ? (index) => {
            setPortfolioId(null);
            setSelectedSpace(index);
          } : undefined}
        />
      )}{" "}
      {selectedSpace !== null && room?.board?.[selectedSpace] && (
        <DeedCard
          room={room}
          index={selectedSpace}
          dark={dark}
          selfId={playerId}
          connected={connected && !motionBusy}
          serverError={error}
          onClose={() => setSelectedSpace(null)}
          onAction={(action) => send(action, { space: selectedSpace })}
          onTrade={() => openTrade()}
        />
      )}
      {tradeModal && room && (
        <TradeBuilder
          room={room}
          selfId={playerId}
          targetId={tradePartner}
          counter={tradeCounter}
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
              <LiveTradeOffer trade={room.pendingTrade} room={room} selfId={playerId}
                locked={!connected || motionBusy || room.phase === "moving"} onAction={actOnTrade} />
            </>
          )}
          {!room.deals?.length && (
            <p className="muted">Trade outcomes will appear here.</p>
          )}
          {room.deals
            ?.slice()
            .reverse()
            .map((deal, i) => (
              <section className="deal-history" key={deal.id || i}>
                <span>{deal.status ? tradeStatusLabel[deal.status] : "Trade"}</span>
                <TradeSummary trade={deal} room={room} />
              </section>
            ))}
        </Modal>
      )}
    </>
  );
  const moving = room?.phase === "moving" || motionBusy;
  const timerDeadline = connected && !moving && room?.status === "playing" && !currentPlayer?.bankrupt
    ? room.phase === "auction" && room.auction?.bidders.includes(playerId) && room.auction.highBidder !== playerId
      ? room.auction.deadline
      : room.currentPlayerId === playerId
        ? room.phase === "card" && !room.pendingCard?.closingAt
          ? room.pendingCard?.deadline
          : room.turnDeadline
        : null
    : null;
  const lastCountdownTick = useRef("");
  useEffect(() => {
    if (!sound || !timerDeadline) return;
    let timer: number;
    const tick = () => {
      const remaining = timerDeadline * 1000 - Date.now();
      const seconds = Math.ceil(remaining / 1000);
      if (seconds <= 0) return;
      const key = `${timerDeadline}:${seconds}`;
      if (!document.hidden && seconds <= 10 && lastCountdownTick.current !== key) {
        lastCountdownTick.current = key;
        playTableSound("countdown");
      }
      const untilNext = remaining - (Math.min(seconds, 11) - 1) * 1000;
      timer = window.setTimeout(tick, untilNext + 10);
    };
    tick();
    return () => clearTimeout(timer);
  }, [sound, timerDeadline]);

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
              Buy companies, racing circuits, or cities and see who can
              outplay the table.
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
              <span>◷ &nbsp;Resume within 24 hours</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="sunburst">✦</div>
            <div className="floating-card card-yellow">
              <b>GO</b>
              <small>COLLECT {money(GO_SALARY)}</small>
            </div>
            <div className="floating-card card-pink">
              <span className="company-icon">N</span>
              <b>NETFLIX</b>
              <small>{money(2_200)}</small>
            </div>
            <div className="floating-card card-blue">
              <span className="company-icon">◉</span>
              <b>GOOGLE</b>
              <small>MAKE YOUR MOVE</small>
            </div>
            <div className="hero-token" aria-hidden="true"><span>2</span></div>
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
              Waiting on your <em>next big move.</em>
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
                    {p && p.id !== room.hostId && playerId === room.hostId && (
                      <button type="button" className="seat-remove" aria-label={`Remove ${p.name} from lobby`}
                        title={`Remove ${p.name}`} disabled={!connected}
                        onClick={() => send("remove_lobby_player", { targetId: p.id })}>
                        ×
                      </button>
                    )}
                    {p ? (
                      <>
                        <div
                          className="seat-token"
                          style={{
                            "--seat-color": displayPlayerColor(p.color, i),
                          } as React.CSSProperties}
                        >
                          {i + 1}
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
                <b className="field-caption">YOUR TOKEN COLOR</b>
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
                      style={{ background: displayPlayerColor(color) }}
                      onClick={() => send("choose_color", { color })}
                    >
                      {currentPlayer?.color === color ? "✓" : ""}
                    </button>
                  ))}
                </div>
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
                    disabled={!connected || playerId !== room.hostId}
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
                  min={5000}
                  max={100000}
                  step={1000}
                  value={
                    playerId === room.hostId
                      ? settingsCash
                      : room.settings?.startingCash ?? DEFAULT_STARTING_CASH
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
                Saved: {money(room.settings?.startingCash ?? DEFAULT_STARTING_CASH)} ·{" "}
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
                disabled={!connected || playerId !== room.hostId || room.players.length < 2}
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

  const spectating = !!currentPlayer?.quit;
  const canQuit = room.status === "playing" && !!currentPlayer && !currentPlayer.bankrupt;
  const isMyTurn = !spectating && active?.id === playerId;
  const canRoll = isMyTurn && room.phase === "roll" && connected && !moving && !rollPending;
  const rollDice = () => {
    if (!canRoll || pendingRoll.current || !send("roll")) return;
    pendingRoll.current = true;
    setRollPending(true);
  };
  const openQuit = (mode: "home" | "spectate") => {
    setError("");
    setQuitMode(mode);
  };
  const auction = room.phase === "auction" && !moving ? room.auction : null;
  const debt = room.phase === "debt" && !moving ? room.debt : null;
  const debtor = debt && room.players.find((player) => player.id === debt.payerId);
  const canAffordProperty = (currentPlayer?.cash ?? 0) >= (purchaseDeed?.price ?? 0);
  const activeName = active?.name || "The active player";
  const drawnCard = room.phase === "card" && !moving ? room.pendingCard : null;
  const buyer = purchase && room.players.find((p) => p.id === purchase.playerId);
  const boughtSpace = purchase?.space === undefined ? undefined : board[purchase.space];
  const moment = purchase || landing;
  const momentOwner = moment && room.players.find((p) => p.id === moment.playerId);
  const momentSpace = moment?.space ?? moment?.to;
  return (
    <main
      className={`game-shell ${expanded ? "board-focused" : ""} ${motionBusy ? "game-in-motion" : ""}`}
    >
      {theme.id === "companies" && <CompanyLogoDefinitions />}
      {dark && theme.id === "places" && (
        <svg className="landmark-photo-filters" width="0" height="0" aria-hidden="true">
          {/* The blue sky and warm stone separate by chroma, even at identical brightness. */}
          <filter id="atlas-floodlit" colorInterpolationFilters="sRGB">
            <feColorMatrix in="SourceGraphic" result="stone"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  17 0 -17 0 .12"/>
            <feColorMatrix in="SourceGraphic" result="lights"
              values=".95 .25 0 0 -.22  .12 1.1 .1 0 -.24  .1 .4 .91 0 -.20  0 0 0 1 0"/>
            <feComposite in="lights" in2="stone" operator="in" result="building"/>
            <feFlood floodColor="#020408" result="sky"/>
            <feComposite in="building" in2="sky" operator="over"/>
          </filter>
          <filter id="atlas-moonlight" colorInterpolationFilters="sRGB">
            <feColorMatrix values=".58 .08 0 0 -.17
                                   .15 .59 .12 0 -.21
                                   .12 .30 .67 0 -.25
                                   0 0 0 1 0" />
          </filter>
          {/* Keep black skies and neutralize tungsten light without flattening reflections. */}
          <filter id="landmark-night-sky" colorInterpolationFilters="sRGB">
            <feColorMatrix values=".60 .18 .13 0 0
                                   .26 .66 .12 0 0
                                   .40 .20 .62 0 0
                                   0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="linear" slope="1.2" intercept="-.06"/>
              <feFuncG type="linear" slope="1.24" intercept="-.075"/>
              <feFuncB type="linear" slope="1.31" intercept="-.16"/>
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      {overlays}
      {drawnCard && <DrawnCard key={drawnCard.id} card={drawnCard} theme={theme.id}
        playerName={room.players.find((p) => p.id === drawnCard.playerId)?.name || "the current player"}
        canContinue={drawnCard.playerId === playerId} connected={connected}
        onContinue={() => send("continue_card", { cardId: drawnCard.id })} />}
      {quitMode && canQuit && (
        <Modal title={quitMode === "spectate" ? "Quit and spectate?" : "Quit this game?"} onClose={() => { if (!quitPending) setQuitMode(null); }} className="quit-dialog">
          <p>Your assets go to the Bank. {quitMode === "spectate" ? "You can keep watching the match." : "You’ll return to the home screen."}</p>
          {moving && <p className="muted">You can quit as soon as the pawn stops moving.</p>}
          {error && <p className="error-banner" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="secondary-action" disabled={quitPending} onClick={() => setQuitMode(null)}>Keep playing</button>
            <button className="quit-confirm-button" disabled={!connected || moving || quitPending} onClick={() => {
              if (send("quit_game")) {
                leaveAfterQuit.current = quitMode === "home";
                setQuitPending(true);
              }
            }}>
              {quitPending ? "Leaving…" : quitMode === "spectate" ? "Quit & spectate" : "Quit game"}
            </button>
          </div>
        </Modal>
      )}
      <section className="game-layout">
        <aside className="table-rail" aria-label="Players and table tools">
          <a className="brand game-brand" href="/" aria-label="Monopoly World Tour home">
            <span className="brand-mark" aria-hidden="true">M</span>
            MONOPOLY
          </a>
          <section className="player-rail" aria-label="Players at the table">
            <div className="section-kicker">
              THE TABLE
              <span>{room.players.filter((p) => !p.bankrupt).length} PLAYERS</span>
            </div>
            <div className="player-cards">
              {room.players.map((p, i) => {
                const takingTurn = room.phase !== "done" && p.id === room.currentPlayerId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={moving}
                    onClick={() => setPortfolioId(p.id)}
                    aria-label={`View ${p.name}'s portfolio`}
                    aria-describedby={`player-status-${i}`}
                    className={`player-card ${takingTurn ? "turn" : ""} ${p.bankrupt ? "eliminated" : ""}`}
                    style={{ "--player-color": displayPlayerColor(p.color, i) } as React.CSSProperties}
                  >
                    <span className="player-token">
                      <span className="player-number">{i + 1}</span>
                    </span>
                    <span className="player-info">
                      <b>{p.name}</b>
                      <small id={`player-status-${i}`}>
                        {takingTurn ? (p.id === playerId ? "YOUR TURN" : "TAKING TURN") :
                          p.quit ? "LEFT GAME" : p.bankrupt ? "BANKRUPT" : !p.connected ? "OFFLINE" :
                          `${p.properties.length} ${p.properties.length === 1 ? "PROPERTY" : "PROPERTIES"}`}
                        {takingTurn && !p.connected && " · OFFLINE"}
                        {!takingTurn && p.id === playerId && " · YOU"}
                      </small>
                    </span>
                    <span className="player-card-footer">
                      <AnimatedCash amount={p.cash} />
                      {takingTurn && room.turnDeadline && <TurnCountdown deadline={room.turnDeadline} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <div className="table-options">
            <nav className="table-shortcuts" aria-label="Table tools">
              {!spectating && (
                <>
                  <button type="button" disabled={moving} onClick={() => setPortfolioId(playerId)}>
                    My properties
                  </button>
                  <button
                    type="button"
                    disabled={moving || !["roll", "end", "debt"].includes(room.phase) || !!room.pendingTrade || currentPlayer?.bankrupt}
                    onClick={() => openTrade()}
                  >
                    Make a trade
                  </button>
                </>
              )}
              <button type="button" aria-pressed={sound} onClick={() => {
                if (!sound) {
                  setTableSound(true);
                  unlockTableSound();
                }
                setSound(!sound);
              }}>{sound ? "Sound on" : "Sound off"}</button>
            </nav>
            <div className="table-invite">
              <button type="button" className="subtle-button" onClick={copyInvite}>
                {copied ? "Invite copied ✓" : "Invite friends ↗"}
              </button>
              <small>Room {room.code}</small>
            </div>
            {canQuit && (
              <div className="quit-options">
                <button type="button" className="secondary-action" onClick={() => openQuit("home")}>Quit game</button>
                <button type="button" className="secondary-action" onClick={() => openQuit("spectate")}>Quit &amp; spectate</button>
              </div>
            )}
            {spectating && (
              <div className="quit-options">
                <span role="status">Spectating</span>
                <a className="secondary-action" href="/">Back to home</a>
              </div>
            )}
          </div>
        </aside>
        <div className="board-column">
          <div
            className={`board-viewport ${zoom > 1 ? "is-zoomed" : ""}`}
            tabIndex={0}
            aria-label="Game board. Scroll to explore when zoomed."
          >
            <div className="board-wrap" style={{ width: `${zoom * 100}%` }}>
              <div className={`board ${purchase ? "is-celebrating" : ""}`} data-board={theme.id}
                style={{ "--end-track": `${END_TRACK}fr` } as React.CSSProperties}>
                <div className={`board-center ${auction || (debt && debtor) ? "board-center-panel" : ""}`}>
                  {auction ? (
                    <AuctionPanel
                      key={auction.id ?? auction.space}
                      auction={auction}
                      space={board[auction.space]}
                      theme={theme.id}
                      players={room.players}
                      player={currentPlayer}
                      connected={connected}
                      onBid={(amount) => send("bid", { auctionId: auction.id, amount })}
                      onPass={() => send("pass_bid", { auctionId: auction.id })}
                    />
                  ) : debt && debtor ? (
                    <DebtPanel
                      key={`${debt.payerId}:${debt.creditorId}:${debt.amount}:${debt.reason}`}
                      debt={debt}
                      payer={debtor}
                      creditor={room.players.find((player) => player.id === debt.creditorId)}
                      isPayer={!spectating && debt.payerId === playerId}
                      connected={connected}
                      canManageProperties={Object.values(room.owned ?? {}).includes(playerId)}
                      tradeOpen={!!room.pendingTrade}
                      error={error}
                      onManageProperties={() => setPortfolioId(playerId)}
                      onTrade={() => room.pendingTrade ? setDealsOpen(true) : openTrade()}
                      onSettle={() => send("settle_debt")}
                      onBankruptcy={() => send("declare_bankruptcy")}
                    />
                  ) : (
                    <div className="edition-console">
                      {theme.id === "companies" && <ExchangeChart />}
                      {theme.id === "places" && <AtlasMap />}
                      {theme.id === "f1" && (
                        <img className="f1-straight" src={dark ? f1StraightNight : f1StraightDay}
                          alt="" draggable={false} />
                      )}
                      <div className="center-title">
                        MONOPOLY<span>{theme.id === "companies" ? "Company Exchange" : theme.title}</span>
                      </div>
                      <div className="center-dice">
                        <Dice values={room.dice} roll={dicePlayback} rolling={rolling}
                          onRoll={canRoll ? rollDice : undefined}
                          rollLabel={active?.jailed ? "Roll for doubles" : "Roll dice"} />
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
                    </div>
                  )}
                </div>
                {board.map((space, i) => {
                  const ownerIndex = room.players.findIndex((player) => player.id === room.owned?.[String(i)]);
                  const owner = room.players[ownerIndex];
                  return (
                    <BoardTile
                      key={i}
                      space={space}
                      theme={theme.id}
                      dark={dark}
                      index={i}
                      ownerName={owner?.name}
                      ownerColor={owner && displayPlayerColor(owner.color, ownerIndex)}
                      rent={room.rentQuotes?.[String(i)]}
                      occupied={room.players.some(p => !p.bankrupt && p.position === i)}
                      active={!moving && active?.position === i}
                      selected={selectedSpace === i}
                      buildings={room.buildings?.[String(i)] || 0}
                      mortgaged={room.mortgaged?.includes(i) ?? false}
                      purchased={purchase?.space === i}
                      landed={landing?.to === i}
                      onSelect={selectBoardSpace}
                    />
                  );
                })}
                {moment && momentSpace !== undefined && (
                  <div className="board-moments">
                    <TileMoment key={moment.id} space={momentSpace} color={displayPlayerColor(momentOwner?.color)} purchase={!!purchase} />
                  </div>
                )}
                {purchase && buyer && boughtSpace && (
                  <div className={`board-purchase ${auction ? "purchase-over-auction" : ""}`} key={purchase.id} style={{"--purchase-color": displayPlayerColor(buyer.color)} as React.CSSProperties}>
                    <span className="purchase-perimeter" aria-hidden="true" />
                    <div className="purchase-message" role="status">
                      <span>Property bought</span>
                      <strong>{boughtSpace.name}</strong>
                      <span>{buyer.name} paid {money(purchase.amount ?? boughtSpace.price ?? 0)}</span>
                    </div>
                  </div>
                )}
                <div className="cell-bars" aria-hidden="true">
                  <i/><i/><i/><i/><i/><i/>
                </div>
                <div className="pawn-layer">
                  {room.players.map((player, index) => (
                    <Pawn
                      key={player.id}
                      player={player}
                      occupants={room.players.filter(p => !p.bankrupt && p.position === player.position && (player.position !== 10 || !!p.jailed === !!player.jailed)).map(p => p.id)}
                      index={index}
                      current={player.id === room.currentPlayerId}
                      event={room.lastEvent?.playerId === player.id ? room.lastEvent : undefined}
                      playbackDelay={dicePlayback?.id === room.lastEvent?.id ? dicePlayback?.delay : undefined}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="game-toolbar">
          <button type="button" className="game-theme-button" aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
            <span aria-hidden="true">{dark ? "☀" : "☾"}</span>
          </button>
          <details
            className="game-menu"
            onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("button")) {
                event.currentTarget.open = false;
              }
            }}
          >
            <summary aria-label="Game menu"><span aria-hidden="true" /></summary>
            <div className="global-controls">{rulesButton}{accountButton}</div>
          </details>
        </div>
        <aside className="action-rail" aria-label="Turn controls and table activity">
          <div className="board-size-controls" role="group" aria-label="Board size">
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
            <button type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Fit" : "Expand"}
            </button>
          </div>
          {!connected && (
            <div className="connection-banner" role="status">
              {spectating ? "Spectator mode." : "Your seat is reserved."} {error || "Connecting to your table…"}{" "}
              <button onClick={() => void joinRoom(room.code)}>{spectating ? "Reconnect" : "Rejoin table"}</button>
            </div>
          )}
          {error && connected && debt?.payerId !== playerId && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}
          {isMyTurn && room.phase === "roll" && active?.jailed && (
            <div className="turn-card">
              <span className="section-kicker">IN JAIL</span>
              <div className="jail-actions">
                <button disabled={!connected} onClick={() => send("pay_jail")}>Pay {money(JAIL_BAIL)} bail</button>
                {(active.getOutCards || 0) > 0 && (
                  <button disabled={!connected} onClick={() => send("use_jail_card")}>Use Jail card</button>
                )}
              </div>
            </div>
          )}
          {!auction && !debt && !spectating && room.phase !== "done" && <div className="action-panel">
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
            ) : room.phase === "buy" && room.currentPlayerId === playerId ? (
              <>
                <div className="action-company">
                  <span
                    className={`action-company-mark ${purchaseLogo ? "property-brand-mark" : ""}`}
                    style={purchaseLogo ? undefined : {
                      background: purchaseDeed?.color || "#f5c842",
                    }}
                  >
                    {purchaseLogo ? <CompanyLogo name={purchaseDeed.name} /> : "✦"}
                  </span>
                  <div>
                    <small>UNOWNED PROPERTY</small>
                    <b>{purchaseDeed?.name || "Unclaimed property"}</b>
                  </div>
                </div>
                <p className="action-copy">
                  {canAffordProperty ? "Buy at the listed price or send this property to auction." : "You need more cash to buy this property. Send it to auction to continue."}
                </p>
                <div className="price-line">
                  <span>BUY IT FOR</span>
                  <b>{money(purchaseDeed?.price || 0)}</b>
                </div>
                <button
                  className="primary-button action-button"
                  disabled={moving || !connected || !canAffordProperty}
                  onClick={() => send("buy")}
                >
                  BUY {purchaseDeed?.type === "company" ? theme.singular.toUpperCase() : "PROPERTY"} <span>→</span>
                </button>
                <button className="text-button" disabled={!connected} onClick={() => send("decline")}>
                  Pass and start an auction
                </button>
              </>
            ) : (
              <div className="empty-action">
                {room.phase === "roll" && (
                  <h2>{isMyTurn ? "Roll the dice to take your turn." : `Waiting for ${activeName} to roll.`}</h2>
                )}
                {room.phase === "buy" && <h2>{activeName} is considering {purchaseDeed?.name || "a property"}.</h2>}
                {room.phase === "card" && <h2>{activeName} is reading a card.</h2>}
                {room.phase === "end" && <h2>Finishing the turn…</h2>}
              </div>
            )}
          </div>}
          <GameLog key={room.code} room={room} selfId={playerId} locked={!connected || moving}
            onDeals={() => setDealsOpen(true)} onTradeAction={actOnTrade} />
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

const BoardTile = memo(function BoardTile({
  space,
  theme,
  dark,
  index,
  ownerName,
  ownerColor,
  rent,
  active,
  occupied,
  selected,
  onSelect,
  buildings,
  mortgaged,
  purchased,
  landed,
}: {
  space: Space;
  theme: ThemeId;
  dark: boolean;
  index: number;
  ownerName?: string;
  ownerColor?: string;
  rent?: number;
  active: boolean;
  occupied: boolean;
  selected: boolean;
  onSelect: (index: number) => void;
  buildings: number;
  mortgaged: boolean;
  purchased: boolean;
  landed: boolean;
}) {
  const corner = index % 10 === 0;
  const color = GROUP_COLORS[space.group || ""] || space.color || "#e5dfcf";
  const { row, col } = gridPosition(index);
  const side = corner ? undefined : row === 1 ? "top" : row === 11 ? "bottom" : col === 1 ? "left" : "right";
  const property = ["company", "railroad", "utility"].includes(space.type);
  const hotel = buildings === 5;
  const logo = theme === "companies" && property ? COMPANY_LOGOS[space.name] : undefined;
  const circuit = theme === "f1" && space.type === "company";
  const landmark = theme === "places" && space.type === "company" ? LANDMARKS[space.name] : undefined;
  const special = specialSpaceKind(space);
  const symbol = property ? propertySymbolFor(space, theme) : undefined;
  const tax = space.type === "tax" ? space.amount ?? (space.name === "Luxury Tax" ? 1000 : 2000) : null;
  const mark = space.icon || "✦";
  const valueLabel = ownerName ? "Rent" : "Price";
  const amount = ownerName ? rent : space.price;
  const value = ownerName ? rentLabel(space, rent, true) : amount == null ? "" : money(amount);
  const compactValue = amount != null && amount >= 1000 && amount % 10 === 0 && !(ownerName && space.type === "utility")
    ? `$${amount / 1000}k`
    : value;
  const tileLabel = space.name;

  return (
    <button
      type="button"
      className={`tile ${corner ? "corner" : "edge"} ${property ? "property-tile" : "special-tile"} ${space.type === "go" ? `go-tile go-${theme}` : ""} ${selected ? "selected-tile" : ""} ${mortgaged ? "mortgaged-tile" : ""} ${purchased ? "purchased-tile" : ""} ${landed ? "landed-tile" : ""} ${active ? "active-tile" : ""}`}
      style={
        {
          "--tile-color": color,
          "--property-owner-color": ownerColor,
          gridRow: row,
          gridColumn: col,
        } as React.CSSProperties
      }
      data-occupied={occupied || undefined}
      data-edge={side}
      data-space={index}
      data-space-kind={special || symbol}
      data-development={buildings > 0 ? buildings : undefined}
      data-company-logo={logo ? logo[0] : undefined}
      data-circuit={circuit ? space.name : undefined}
      data-landmark={landmark ? true : undefined}
      onClick={() => onSelect(index)}
      title={[space.name, landmark?.landmark, ownerName, property && value ? `${valueLabel} ${ownerName ? rentLabel(space, rent) : value}` : null].filter(Boolean).join(" · ")}
      aria-label={`${space.name}${space.type === "go" ? `, collect ${money(GO_SALARY)}` : ""}${ownerName ? `, owned by ${ownerName}, rent ${rentLabel(space, rent)}` : space.price ? `, ${money(space.price)}` : ""}${tax !== null ? `, pay ${money(tax)}` : ""}${buildings === 5 ? ", hotel" : buildings > 0 ? `, ${buildings} ${buildings === 1 ? "house" : "houses"}` : ""}${mortgaged ? ", mortgaged" : ""}`}
      aria-pressed={selected}
    >
      {landmark && (
        <span className="tile-landmark" aria-hidden="true">
          <img src={landmarkPhotoUrl(landmark, dark)} data-night={dark ? landmark.nightFilter ?? true : undefined} alt="" decoding="async"
            style={{ objectPosition: landmark.focus }} />
        </span>
      )}
      {space.type === "company" && (
        <div className="tile-band" aria-hidden="true">
          {buildings > 0 && (
            <span key={buildings} className="tile-development">
              {hotel ? <span className="development-star" /> : (
                [1, 2, 3, 4].map((level) => (
                  <span key={level} className="development-dot" data-lit={level <= buildings || undefined} />
                ))
              )}
            </span>
          )}
        </div>
      )}
      {special === "jail" ? (
        <div className="jail-corner" aria-hidden="true">
          <b>Jail</b><span>Just Visiting</span>
        </div>
      ) : space.type === "go" ? (
        <div className="go-content" aria-hidden="true">
          {theme === "f1" && (
            <span className="go-flag">
              <i /><i /><i /><i /><i /><i />
            </span>
          )}
          {theme === "places" ? (
            <svg className="go-journey" viewBox="0 0 100 100" fill="none">
              <circle cx="73" cy="50" r="22" fill="#ffb785" opacity=".88"/>
              <path d="M0 61 23 39 37 54 47 45 68 63 88 44 100 56V100H0Z" fill="#297479"/>
              <path d="M0 68 22 54 38 64 67 49 84 61 100 52V100H0Z" fill="#144a54"/>
              <path d="M0 79 13 75 18 76 27 73 32 74 49 70 55 71 72 68 80 69 100 63V100H0Z" fill="#f8f6ea"/>
              <path d="M0 82 13 78 18 79 27 76 32 77 49 73 55 74 72 71 80 72 100 66V100H0Z" fill="#0b303c"/>
              <g className="go-mark">
                <path d="M-2 22Q20 5 33 18C51 36 60 7 43 11S52 34 73 17" stroke="currentColor" strokeDasharray="3 3" strokeWidth="1.6"/>
                <path d="M68 13 93 5 82 24 78 16 89 8 75 15Z" fill="currentColor"/>
              </g>
            </svg>
          ) : (
            <span className="go-mark">{theme === "f1" ? "START / FINISH" : "OPENING BELL"}</span>
          )}
          {theme === "companies" && (
            <svg className="go-market" viewBox="0 0 100 100" fill="none">
              <path d="M0 70 19 56 40 64 65 39 77 46 100 22V100H0Z" fill="currentColor" opacity=".1"/>
              <path d="M0 70 19 56 40 64 65 39 77 46 96 27M84 27H96V39" stroke="currentColor" strokeWidth="3"/>
            </svg>
          )}
          <b>GO</b>
          <span className="go-payout">→ {money(GO_SALARY)}</span>
        </div>
      ) : (
        <div className="tile-content">
          {logo && <CompanyLogo name={space.name} />}
          {circuit && <CircuitOutline name={space.name} />}
          {symbol && (theme === "places" ? <AtlasArt kind={symbol} name={space.name} /> : theme === "f1" ? <PaddockIcon name={space.name} /> : <BoardSymbol kind={symbol} />)}
          {special && <SpecialSpaceMark theme={theme} kind={special} />}
          {!property && !special && <span className="special-icon" aria-hidden="true">{mark}</span>}
          {landmark && <AtlasLettering name={space.name} />}
          {!logo && !landmark && (
            <b className={property ? "tile-name" : "special-name"}>
              {special === "chest" ? (
                <><span className="chest-prefix">Community </span>Chest</>
              ) : tileLabel}
            </b>
          )}
          {tax !== null && <small className="special-space-cost">{money(tax)}</small>}
        </div>
      )}
      {property && (
        <div className="tile-meta">
          {!logo && !circuit && !landmark && !symbol && <span className="tile-mark" aria-hidden="true">{mark}</span>}
          {value && (
            <small className="tile-value" data-long={value.length > 6 || undefined} data-value-kind={ownerName ? "rent" : "price"} aria-hidden="true">
              <span className="tile-value-full">{value}</span>
              <span className="tile-value-compact">{compactValue}</span>
            </small>
          )}
          {mortgaged && (
            <span className="tile-mortgage" aria-hidden="true" title="Mortgaged">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="3" y="7" width="10" height="7" rx="1.5" />
                <path d="M5 7V5a3 3 0 0 1 6 0v2M8 9.5v2" />
              </svg>
            </span>
          )}
        </div>
      )}
      {ownerColor && (
        <span
          className="ownership-strip"
          aria-hidden="true"
          style={{ "--owner-color": ownerColor } as React.CSSProperties}
        />
      )}
    </button>
  );
});

function TurnCountdown({ deadline }: { deadline: number }) {
  const now = useDeadlineClock(deadline);
  const secondsLeft = Math.max(0, Math.ceil(deadline - now / 1000));
  return <span className={`turn-countdown ${secondsLeft < 15 ? "urgent" : ""}`}>{secondsLeft}s</span>;
}

const AnimatedCash = memo(function AnimatedCash({ amount }: { amount: number }) {
  const [display, setDisplay] = useState(amount);
  const previous = useRef(amount);
  useEffect(() => {
    const start = previous.current;
    previous.current = amount;
    if (start === amount) return;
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
});

export default App;
