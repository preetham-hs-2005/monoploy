import type { Space } from "./types";

export function rentText(space: Space) {
  if (space.rentMultiplier) return `${space.rentMultiplier}× dice`;
  return typeof space.currentRent === "number"
    ? `$${space.currentRent.toLocaleString()}`
    : "—";
}
