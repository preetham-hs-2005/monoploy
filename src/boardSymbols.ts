import type { Space, ThemeId } from "./types";

export type IllustrationKind = "go" | "chance" | "chest" | "jail" | "go-to-jail" | "parking" | "income-tax" | "luxury-tax";

export type BoardSymbolKind =
  | "support-car" | "train" | "cargo-plane" | "wind-tunnel" | "simulator" | "power" | "water";

const SPECIAL_ILLUSTRATIONS: Partial<Record<Space["type"], IllustrationKind>> = {
  go: "go",
  chance: "chance",
  chest: "chest",
  jail: "jail",
  "go-to-jail": "go-to-jail",
  parking: "parking",
};

const BOARD_PROPERTY_SYMBOLS: Partial<Record<ThemeId, Record<string, BoardSymbolKind>>> = {
  f1: {
    "Safety Car": "support-car",
    "Medical Car": "support-car",
    "Team Truck": "support-car",
    "Cargo Plane": "cargo-plane",
    "Wind Tunnel": "wind-tunnel",
    Simulator: "simulator",
  },
  places: {
    "Atlantic Rail": "train",
    "Pacific Rail": "train",
    "Euro Express": "train",
    "Orient Express": "train",
    "Power Grid": "power",
    "Water Works": "water",
  },
};

export function illustrationFor(space: Space): IllustrationKind | undefined {
  if (space.type === "tax") return space.name === "Luxury Tax" ? "luxury-tax" : "income-tax";
  return SPECIAL_ILLUSTRATIONS[space.type];
}

export function propertySymbolFor(space: Space, theme: ThemeId): BoardSymbolKind | undefined {
  return BOARD_PROPERTY_SYMBOLS[theme]?.[space.name];
}
