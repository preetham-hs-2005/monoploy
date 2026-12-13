import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { drawDice } from "./diceRender";

import {
  displayPlayerColor,
  END_TRACK,
  ROLL_MS,
  movementLead,
  STEP_MS,
  gridPosition,
  movementSteps,
} from "./motion";
import type { GameEvent } from "./motion";
export type { GameEvent } from "./motion";
const trackUnits = 9 + END_TRACK * 2;
const tokenOffsets = [
  [0, 0],
  [.11, .06],
  [-.11, .06],
  [-.11, -.06],
  [.11, -.06],
];

function trackPosition(track: number, fraction = .5) {
  const corner = track === 1 || track === 11;
  const before = track === 1 ? 0 : END_TRACK + track - 2;
  const share = (before + fraction * (corner ? END_TRACK : 1)) / trackUnits;
  const gapOffset = track - 1 - share * 10;
  return `calc(${share * 100}% + ${gapOffset} * var(--board-gap))`;
}

function tokenLane(track: number, corner: boolean) {
  const inside = corner ? .62 : .70;
  if (track === 1) return inside;
  if (track === 11) return 1 - inside;
  return .5;
}

export function Dice({ values, rolling, large = false }: {
  values?: number[] | null;
  rolling: boolean;
  large?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const first = values?.[0] ?? 1;
  const second = values?.[1] ?? 1;
  const settled = useRef([first, second]);
  useLayoutEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const result = [first, second];
    const prior = settled.current;
    const animate = rolling && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = performance.now();
    let frame = 0;
    let width = 0;
    let height = 0;
    const measure = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      width = element.clientWidth;
      height = element.clientHeight;
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const paint = (now: number) => {
      const progress = animate ? Math.min(1, (now - started) / ROLL_MS) : 1;
      if (width && height) drawDice(context, width, height, result, prior, progress);
      return progress;
    };
    const tick = (now: number) => {
      if (paint(now) < 1) frame = requestAnimationFrame(tick);
    };
    const resized = new ResizeObserver(() => {
      measure();
      paint(performance.now());
    });
    measure();
    tick(started);
    resized.observe(element);
    if (!rolling) settled.current = result;
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  }, [first, second, rolling]);
  return (
    <div className={`dice-pair physical-dice ${rolling ? "is-rolling" : ""} ${large ? "large-dice" : ""}`}
      aria-label={rolling ? "Rolling dice" : values ? `Dice: ${values.join(" and ")}` : "Dice ready"}>
      <canvas ref={canvas} className="dice-canvas" aria-hidden="true" />
    </div>
  );
}

export function TileMoment({ space, color, purchase }: { space: number; color: string; purchase?: boolean }) {
  const { row, col } = gridPosition(space);
  return (
    <div className={`tile-moment ${purchase ? "tile-moment-purchase" : ""}`} aria-hidden="true" style={{
      "--moment-color": color,
      left: trackPosition(col), top: trackPosition(row),
    } as CSSProperties}>
      <i className="moment-ring" />
      {Array.from({length: purchase ? 12 : 6}, (_, index) => (
        <i key={index} className="moment-spark" style={{"--angle": `${index * (purchase ? 30 : 60)}deg`, "--spark-delay": `${(index % 3) * 27}ms`} as CSSProperties} />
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
  const [direction, setDirection] = useState(0);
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
  const lead = event ? movementLead(event) : 0;
  useLayoutEffect(() => {
    const path = JSON.parse(pathText) as number[];
    const timers: number[] = [];
    const frame = requestAnimationFrame(() => {
      const elapsed = startedAt ? Date.now() - startedAt * 1000 : 0;
      const duration = lead + path.length * STEP_MS;
      if ((kind !== "roll" && kind !== "card_move") || actor !== player.id || elapsed >= duration) {
        setPosition(player.position);
        setMoving(false);
        return;
      }
      const travel = (step: number) => {
        const from = gridPosition(path[step - 1] ?? origin);
        const to = gridPosition(path[step]);
        setDirection(Math.atan2(to.row - from.row, to.col - from.col) * 180 / Math.PI);
        setMoving(true);
        setPosition(path[step]);
      };
      const currentStep = Math.floor((elapsed - lead) / STEP_MS);
      if (currentStep >= 0 && path.length) travel(Math.min(currentStep, path.length - 1));
      else {
        setMoving(false);
        setPosition(origin);
      }
      path.forEach((_, index) => {
        if (index <= currentStep) return;
        timers.push(window.setTimeout(() => travel(index), lead + index * STEP_MS - elapsed));
      });
      timers.push(window.setTimeout(() => {
        setPosition(player.position);
        setMoving(false);
      }, duration - elapsed));
    });
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [
    eventId,
    kind,
    actor,
    origin,
    destination,
    pathText,
    startedAt,
    lead,
    player.id,
    player.position,
  ]);
  if (player.bankrupt) return null;
  const { row, col } = gridPosition(position);
  const [along, across] = tokenOffsets[index % tokenOffsets.length];
  const sideEdge = col === 1 || col === 11;
  const corner = sideEdge && (row === 1 || row === 11);
  const xOffset = sideEdge ? across : along;
  const yOffset = sideEdge ? along : across;
  const color = displayPlayerColor(player.color, index);
  return (
    <div
      className={`board-pawn ${current ? "current-pawn" : ""} ${moving ? "moving-pawn" : ""}`}
      style={
        {
          left: trackPosition(col, tokenLane(col, corner) + xOffset),
          top: trackPosition(row, tokenLane(row, corner) + yOffset),
          "--pawn-color": color,
          "--token-direction": `${direction}deg`,
        } as CSSProperties
      }
      title={`${player.name} · space ${position}`}
      aria-label={`${player.name}'s token at space ${position}`}
    >
      <span className="token-trail" aria-hidden="true" />
      <span className="token-dot pawn-figure" aria-hidden="true">{index + 1}</span>
      <span className="pawn-name">{player.name}</span>
    </div>
  );
}
