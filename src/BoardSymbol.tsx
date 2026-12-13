import type { BoardSymbolKind } from "./boardSymbols";

const SYMBOL_TEXT: Partial<Record<BoardSymbolKind, string>> = {
  chance: "?",
  "go-to-jail": "↘",
  parking: "P",
};

export function BoardSymbol({ kind }: { kind: BoardSymbolKind }) {
  return (
    <span className="board-symbol" data-symbol={kind} aria-hidden="true">
      <span className="board-symbol-shape">{SYMBOL_TEXT[kind]}</span>
    </span>
  );
}
