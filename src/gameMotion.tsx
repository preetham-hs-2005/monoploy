import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import {
  displayPlayerColor,
  END_TRACK,
  movementLead,
  movementStepMs,
  gridPosition,
  movementSteps,
  isMovementEvent,
} from "./motion";
import type { GameEvent } from "./motion";
export type { GameEvent } from "./motion";
const trackUnits = 9 + END_TRACK * 2;
function trackCoordinates(track: number, fraction = .5) {
  const corner = track === 1 || track === 11;
  const before = track === 1 ? 0 : END_TRACK + track - 2;
  const share = (before + fraction * (corner ? END_TRACK : 1)) / trackUnits;
  return { share, gaps: track - 1 - share * 10 };
}

function trackPosition({ share, gaps }: ReturnType<typeof trackCoordinates>) {
  return `calc(${share * 100}% + ${gaps} * var(--board-gap))`;
}

function tokenLane(track: number) {
  // Run along the inside edge so the moving dot and trail stay clear of tile labels.
  const inside = .85;
  if (track === 1) return inside;
  if (track === 11) return 1 - inside;
  return .5;
}

export function TileMoment({ space, color, purchase }: { space: number; color: string; purchase?: boolean }) {
  const { row, col } = gridPosition(space);
  return (
    <div className={`tile-moment ${purchase ? "tile-moment-purchase" : ""}`} aria-hidden="true" style={{
      "--moment-color": color,
      left: trackPosition(trackCoordinates(col)), top: trackPosition(trackCoordinates(row)),
    } as CSSProperties}>
      <i className="moment-ring" />
      {Array.from({length: purchase ? 12 : 6}, (_, index) => (
        <i key={index} className="moment-spark" style={{"--angle": `${index * (purchase ? 30 : 60)}deg`, "--spark-delay": `${(index % 3) * 27}ms`} as CSSProperties} />
      ))}
    </div>
  );
}

function pawnCoordinates(position: number, offset = 0, jailed = false) {
  if (position === 10) {
    return { x: trackCoordinates(11, .5 + offset), y: trackCoordinates(1, jailed ? .34 : .69) };
  }
  const { row, col } = gridPosition(position);
  const horizontal = row === 1 || row === 11;
  const corner = horizontal && (col === 1 || col === 11);
  return {
    x: trackCoordinates(col, corner ? .5 + offset : tokenLane(col) + (horizontal ? offset : 0)),
    y: trackCoordinates(row, tokenLane(row) + (horizontal ? 0 : offset)),
  };
}

export function Pawn({
  player,
  index,
  current,
  occupants,
  event,
  playbackDelay = 0,
}: {
  player: {
    id: string;
    name: string;
    position: number;
    bankrupt?: boolean;
    jailed?: boolean;
    color?: string;
  };
  index: number;
  current: boolean;
  occupants: string[];
  event?: GameEvent | null;
  playbackDelay?: number;
}) {
  const count = occupants.length;
  const slot = occupants.indexOf(player.id);
  const offset = count > 1 ? (slot - (count - 1) / 2) * Math.min(.32, .78 / (count - 1)) : 0;
  const elementRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLSpanElement>(null);
  const [travel, setTravel] = useState<"idle" | "waiting" | "moving">("idle");
  const eventId = event?.id;
  const kind = event?.kind;
  const origin = event?.from ?? player.position;
  const destination = event?.to ?? player.position;
  const pathText = JSON.stringify(
    event?.path ?? Array.from({ length: movementSteps(event) }, (_, i) =>
      event?.teleport ? destination : (origin + i + 1) % 40,
    ),
  );
  const startedAt = event?.startedAt;
  const lead = event ? movementLead(event) : 0;
  const stepMs = event ? movementStepMs(event) : undefined;
  useLayoutEffect(() => {
    const pawn = elementRef.current;
    const layer = pawn?.parentElement;
    const path = JSON.parse(pathText) as number[];
    if (!pawn || !layer || !path.length || !isMovementEvent(kind) || !stepMs) {
      const reset = window.setTimeout(() => setTravel("idle"), 0);
      return () => clearTimeout(reset);
    }

    const startTime = (startedAt ?? Date.now() / 1000) * 1000 + lead + playbackDelay;
    const duration = path.length * stepMs;
    if (startTime + duration <= Date.now()) {
      const reset = window.setTimeout(() => setTravel("idle"), 0);
      return () => clearTimeout(reset);
    }

    const positions = [origin, ...path];
    const points = positions.map((position, step) => step === path.length ? pawnCoordinates(position, offset, player.jailed) : pawnCoordinates(position));
    const target = pawnCoordinates(player.position, offset, player.jailed);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let motion: Animation | undefined;
    let trail: Animation | undefined;
    let previousSize = "";
    const animate = () => {
      const width = layer.clientWidth;
      const height = layer.clientHeight;
      const gap = Number.parseFloat(getComputedStyle(layer).getPropertyValue("--board-gap")) || 0;
      const size = `${width}:${height}:${gap}`;
      if (size === previousSize || Date.now() >= startTime + duration) return;
      previousSize = size;

      // Use a fixed grid anchor and animate transforms so individual steps never trigger layout.
      const delta = (point: ReturnType<typeof trackCoordinates>, anchor: typeof point, extent: number) =>
        (point.share - anchor.share) * extent + (point.gaps - anchor.gaps) * gap;
      const keyframes = points.map(({ x, y }) => ({
        transform: `translate3d(${delta(x, target.x, width)}px, ${delta(y, target.y, height)}px, 0) translate(-50%, -50%)`,
      }));
      const delay = startTime - Date.now();
      motion?.cancel();
      trail?.cancel();
      motion = pawn.animate(reduced ? [keyframes[0], keyframes[keyframes.length - 1]] : keyframes, {
        duration, delay, fill: "backwards", easing: reduced ? "steps(1, end)" : "linear",
      });
      if (!reduced && trailRef.current) {
        const directions = path.map((position, step) => {
          const from = gridPosition(positions[step]);
          const to = gridPosition(position);
          return Math.atan2(to.row - from.row, to.col - from.col) * 180 / Math.PI;
        });
        trail = trailRef.current.animate([...directions, directions[directions.length - 1]].map((angle) => ({
          transform: `translateY(-50%) rotate(${angle}deg)`, easing: "steps(1, end)",
        })), { duration, delay, fill: "backwards" });
      }
    };
    animate();
    const resize = new ResizeObserver(animate);
    resize.observe(layer);
    const untilStart = startTime - Date.now();
    const announce = window.setTimeout(() => setTravel(untilStart > 0 ? "waiting" : "moving"), 0);
    const start = untilStart > 0 ? window.setTimeout(() => setTravel("moving"), untilStart) : undefined;
    const end = window.setTimeout(() => {
      resize.disconnect();
      clearTimeout(announce);
      setTravel("idle");
    }, Math.max(0, startTime + duration - Date.now()));
    return () => {
      motion?.cancel();
      trail?.cancel();
      resize.disconnect();
      clearTimeout(announce);
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [eventId, kind, origin, pathText, startedAt, lead, stepMs, playbackDelay, player.position, player.bankrupt, player.jailed, offset]);

  if (player.bankrupt) return null;
  const { x, y } = pawnCoordinates(player.position, offset, player.jailed);
  const color = displayPlayerColor(player.color, index);
  return (
    <div
      ref={elementRef}
      data-occupants={count}
      className={`board-pawn ${current ? "current-pawn" : ""} ${travel === "moving" ? "moving-pawn" : ""}`}
      style={
        {
          left: trackPosition(x),
          top: trackPosition(y),
          "--pawn-color": color,
          "--pawn-step-time": stepMs ? `${stepMs}ms` : undefined,
        } as CSSProperties
      }
      title={travel === "idle" ? `${player.name} · space ${player.position}` : player.name}
      aria-label={travel === "idle" ? `${player.name}'s token at space ${player.position}` : `${player.name}'s token`}
    >
      <span ref={trailRef} className="token-trail" aria-hidden="true" />
      <span className="token-dot pawn-figure" aria-hidden="true">{index + 1}</span>
      <span className="pawn-name">{player.name}</span>
    </div>
  );
}
