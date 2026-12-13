import type { BoardSymbolKind } from "./boardSymbols";

export function BoardSymbol({ kind }: { kind: BoardSymbolKind }) {
  return (
    <span className="board-symbol" data-symbol={kind} aria-hidden="true">
      <span className="board-symbol-shape" />
    </span>
  );
}
