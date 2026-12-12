export type GameEvent = {
  id: string;
  kind: string;
  playerId: string;
  from: number;
  to: number;
  dice?: number[];
  teleport?: boolean;
  space?: number;
  path?: number[];
  startedAt?: number;
  revealAt?: number;
};
export const PLAYER_COLORS = [
  "#db4771",
  "#357ce0",
  "#e5a524",
  "#8653ca",
  "#159d82",
];
export const ROLL_MS = 1100;
export const STEP_MS = 320;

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
  if (!event || event.kind !== "roll") return 0;
  return (
    event.path?.length ??
    (event.teleport ? 1 : (event.to - event.from + 40) % 40)
  );
}
