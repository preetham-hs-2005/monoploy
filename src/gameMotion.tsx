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
// The corner tracks are wider, giving side properties room for upright labels.
function trackCenter(track: number) {
  const units = 9 + END_TRACK * 2;
  if (track === 1) return (END_TRACK / 2 / units) * 100;
  if (track === 11) return (1 - END_TRACK / 2 / units) * 100;
  return ((END_TRACK + track - 2 + 0.5) / units) * 100;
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
      left: `${trackCenter(col)}%`, top: `${trackCenter(row)}%`,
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
  const offsets = [
    [-12, 5],
    [12, 5],
    [0, -10],
    [-12, -16],
    [12, -16],
  ];
  const [dx, dy] = offsets[index % offsets.length];
  const color = displayPlayerColor(player.color, index);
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
          "--token-direction": `${direction}deg`,
          "--inward-x": col === 1 ? 1 : col === 11 ? -1 : 0,
          "--inward-y": row === 1 ? 1 : row === 11 ? -1 : 0,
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
