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

export const ROLL_MS = 820;
export const STEP_MS = 320;
export const END_TRACK = 3.25;

export function movementLead(event: Pick<GameEvent, "kind" | "startedAt" | "movementAt">) {
  if (event.kind !== "roll") return 0;
  return event.startedAt !== undefined && event.movementAt !== undefined
    ? (event.movementAt - event.startedAt) * 1000
    : ROLL_MS;
}

export function gridPosition(index: number) {
  return {
    row:
      index <= 10
        ? 11
        : index <= 20
          ? 21 - index
          : index <= 30
            ? 1
            : index - 29,
    col:
      index <= 10
        ? 11 - index
        : index <= 20
          ? 1
          : index <= 30
            ? index - 19
            : 11,
  };
}

export function movementSteps(event?: GameEvent | null) {
  if (!event || (event.kind !== "roll" && event.kind !== "card_move")) return 0;
  return (
    event.path?.length ??
    (event.teleport ? 1 : (event.to - event.from + 40) % 40)
  );
}
