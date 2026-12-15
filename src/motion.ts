export type GameEvent = {
  id: string;
  kind: string;
  playerId: string;
  from: number;
  to: number;
  dice?: number[];
  teleport?: boolean;
  space?: number;
  amount?: number;
  path?: number[];
  startedAt?: number;
  movementAt?: number;
  stepSeconds?: number;
  revealAt?: number;
};
const seatColors = new Map([
  ["#db4771", "#ff4f8b"], ["#357ce0", "#33bcff"], ["#e5a524", "#ffbf47"], ["#8653ca", "#9f7aff"],
  ["#159d82", "#31dcab"], ["#ed793e", "#ff754d"], ["#29bed0", "#d7f149"], ["#8794a7", "#a9b4c7"],
]);
const fallbackColors = [...seatColors.values()];

export function displayPlayerColor(color?: string, index = 0) {
  return color ? seatColors.get(color) || color : fallbackColors[index % fallbackColors.length];
}

export const ROLL_MS = 1120;
export const STEP_MS = 320;
export const END_TRACK = 1.55;

export function movementLead(event: Pick<GameEvent, "kind" | "startedAt" | "movementAt">) {
  return event.startedAt !== undefined && event.movementAt !== undefined
    ? (event.movementAt - event.startedAt) * 1000
    : event.kind === "roll" ? ROLL_MS : 0;
}

export function movementStepMs(event: Pick<GameEvent, "stepSeconds">) {
  return event.stepSeconds === undefined ? STEP_MS : event.stepSeconds * 1000;
}

export function rollPlaybackDelay(event: GameEvent, receivedAt: number) {
  const scheduledStart = (event.startedAt ?? receivedAt / 1000) * 1000 + movementLead(event);
  return Math.max(0, receivedAt + ROLL_MS + 100 - scheduledStart);
}

export function shouldAnimateRoll(event: GameEvent, phase: string, receivedAt: number) {
  const recentlyRevealed = event.revealAt !== undefined && receivedAt < event.revealAt * 1000 + 1500;
  return event.kind === "roll" && (phase === "moving" || recentlyRevealed);
}

export function gridPosition(index: number) {
  // Start at GO in the upper-left corner and follow the perimeter clockwise.
  if (index <= 10) return { row: 1, col: index + 1 };
  if (index <= 20) return { row: index - 9, col: 11 };
  if (index <= 30) return { row: 11, col: 31 - index };
  return { row: 41 - index, col: 1 };
}

export function isMovementEvent(kind?: string) {
  return kind === "roll" || kind === "card_move" || kind === "jail_move";
}

export function movementSteps(event?: GameEvent | null) {
  if (!event || !isMovementEvent(event.kind)) return 0;
  return (
    event.path?.length ??
    (event.teleport ? 1 : (event.to - event.from + 40) % 40)
  );
}
