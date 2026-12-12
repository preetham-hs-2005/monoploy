import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import {
  PLAYER_COLORS,
  ROLL_MS,
  STEP_MS,
  gridPosition,
  movementSteps,
} from "./motion";
import type { GameEvent } from "./motion";
export type { GameEvent } from "./motion";
// The corner tracks are wider, giving side properties room for upright labels.
function trackCenter(track: number) {
  if (track === 1) return (0.8 / 12.2) * 100;
  if (track === 11) return (11.4 / 12.2) * 100;
  return ((1.6 + track - 2 + 0.5) / 12.2) * 100;
}

export function Dice({
  values,
  rolling,
  large = false,
}: {
  values?: number[] | null;
  rolling: boolean;
  large?: boolean;
}) {
  return (
    <div
      className={`dice-pair ${rolling ? "is-rolling" : ""} ${large ? "large-dice" : ""}`}
      aria-label={
        rolling
          ? "Rolling dice"
          : values
            ? `Dice: ${values.join(" and ")}`
            : "Dice ready"
      }
    >
      {[0, 1].map((index) => (
        <div className="game-die" key={index} data-value={values?.[index] || 1}>
          {Array.from({ length: 9 }, (_, dot) => (
            <i key={dot} className={`pip pip-${dot + 1}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Pawn({
  player,
  index,
  current,
  event,
}: {
  player: {
    id: string;
    name: string;
    token: string;
    position: number;
    bankrupt?: boolean;
    color?: string;
  };
  index: number;
  current: boolean;
  event?: GameEvent | null;
}) {
  const [position, setPosition] = useState(player.position);
  const [moving, setMoving] = useState(false);
  const eventId = event?.id;
  const kind = event?.kind;
  const actor = event?.playerId;
  const origin = event?.from ?? player.position;
  const destination = event?.to ?? player.position;
  const pathText = JSON.stringify(
    event?.path ||
      Array.from({ length: movementSteps(event) }, (_, i) =>
        event?.teleport ? destination : (origin + i + 1) % 40,
      ),
  );
  const startedAt = event?.startedAt;
  const prior = useRef(eventId);
  useLayoutEffect(() => {
    const path = JSON.parse(pathText) as number[];
    const elapsed = startedAt ? Date.now() - startedAt * 1000 : 0;
    const ongoing = elapsed < ROLL_MS + path.length * STEP_MS;
    if (
      kind !== "roll" ||
      actor !== player.id ||
      (!ongoing && prior.current === eventId)
    ) {
      setPosition(player.position);
      setMoving(false);
      prior.current = eventId;
      return;
    }
    prior.current = eventId;
    if (!ongoing) {
      setPosition(player.position);
      setMoving(false);
      return;
    }
    const currentStep = Math.max(0, Math.floor((elapsed - ROLL_MS) / STEP_MS));
    setPosition(
      currentStep > 0 ? path[Math.min(currentStep, path.length) - 1] : origin,
    );
    setMoving(path.length > 0 && elapsed >= ROLL_MS);
    const timers: number[] = [];
    timers.push(
      window.setTimeout(
        () => setMoving(path.length > 0),
        Math.max(0, ROLL_MS - elapsed),
      ),
    );
    path.forEach((position, index) => {
      const delay = ROLL_MS + (index + 1) * STEP_MS - elapsed;
      if (delay > 0)
        timers.push(window.setTimeout(() => setPosition(position), delay));
    });
    timers.push(
      window.setTimeout(
        () => {
          setPosition(player.position);
          setMoving(false);
        },
        Math.max(0, ROLL_MS + path.length * STEP_MS + 160 - elapsed),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [
    eventId,
    kind,
    actor,
    origin,
    destination,
    pathText,
    startedAt,
    player.id,
    player.position,
  ]);
  if (player.bankrupt) return null;
  const { row, col } = gridPosition(position);
  const offsets = [
    [-12, 5],
    [12, 5],
    [0, -10],
    [-12, -16],
    [12, -16],
  ];
  const [dx, dy] = offsets[index % offsets.length];
  const color = player.color || PLAYER_COLORS[index % PLAYER_COLORS.length];
  return (
    <div
      className={`board-pawn ${current ? "current-pawn" : ""} ${moving ? "moving-pawn" : ""}`}
      style={
        {
          left: `${trackCenter(col)}%`,
          top: `${trackCenter(row)}%`,
          "--pawn-color": color,
          "--offset-x": `${dx}px`,
          "--offset-y": `${dy}px`,
        } as CSSProperties
      }
      title={`${player.name} · space ${position}`}
      aria-label={`${player.name}'s pawn at space ${position}`}
    >
      <svg className="pawn-figure" viewBox="0 0 42 56" aria-hidden="true">
        <ellipse cx="21" cy="51" rx="17" ry="4" fill="#222" opacity=".2" />
        <path
          d="M15 23 Q17 34 9 41 L33 41 Q25 34 27 23Z"
          fill={color}
          stroke="#fff"
          strokeWidth="1.6"
        />
        <ellipse
          cx="21"
          cy="44"
          rx="17"
          ry="6"
          fill={color}
          stroke="#fff"
          strokeWidth="1.6"
        />
        <circle
          cx="21"
          cy="17"
          r="13"
          fill={color}
          stroke="#fff"
          strokeWidth="2"
        />
        <path
          d="M12 14 Q14 7 21 7"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          opacity=".4"
          strokeLinecap="round"
        />
        <text x="21" y="22" textAnchor="middle" fontSize="16">
          {player.token}
        </text>
      </svg>
      <span className="pawn-player-number">{index + 1}</span>
      <span className="pawn-name">{player.name}</span>
    </div>
  );
}
