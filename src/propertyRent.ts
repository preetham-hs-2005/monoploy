import type { Space } from "./types";
import { money } from "./economy";

export function rentLabel(space: Space, rent: number | undefined, compact = false) {
  if (rent === undefined) return "—";
  if (space.type === "utility" && rent > 0) return compact ? `${money(rent)}×` : `${money(rent)} × dice total`;
  return money(rent);
}
