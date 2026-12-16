import type { BoardSymbolKind } from "./boardSymbols";

export function BoardSymbol({ kind }: { kind: BoardSymbolKind }) {
  return (
    <span className="board-symbol" data-symbol={kind} aria-hidden="true">
      <span className="board-symbol-shape" />
    </span>
  );
}

const paddockIcons: Record<string, string> = {
  "Safety Car": "M3 19v-5l4-2 5-6h12l4 6 5 2v5h-3m-6 0H12m-6 0H3m5-7h20M16 3h5M9 16a3 3 0 1 0 .01 0m18 0a3 3 0 1 0 .01 0",
  "Medical Car": "M3 19V6h20l5 6 5 2v5h-3m-6 0H12m-6 0H3m17-13v6h8M9 16a3 3 0 1 0 .01 0m18 0a3 3 0 1 0 .01 0",
  "Team Truck": "M2 17V4h20v13H2Zm20-10h6l5 6v5h-3m-6 0h-2m4-11v6h7m-25 4a3 3 0 1 0 .01 0m19 0a3 3 0 1 0 .01 0",
  "Cargo Plane": "M2 6h4l5 4h7L12 2h5l9 8h4q8 3 0 5h-6l-9 7h-5l6-7H7Z",
  "Wind Tunnel": "M2 8h18a3 3 0 1 0-3-3M6 12h23a4 4 0 1 0-4-4M2 16h18a3 3 0 1 1-3 3",
  Simulator: "M11 18H3V3h30v15h-8M18 10a6 6 0 1 0 .01 0M12 15l6 2 6-2m-6 2v5",
};

export function PaddockIcon({ name }: { name: string }) {
  return (
    <svg className="paddock-icon" aria-hidden="true" viewBox="0 0 36 25" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      <path d={paddockIcons[name]} />
      {name === "Medical Car" && <path d="M12 9v6m-3-3h6" stroke="#ef4646" strokeWidth="2.6" />}
      {name === "Safety Car" && <path d="M15 3h7" stroke="#f09a22" strokeWidth="3" />}
    </svg>
  );
}
