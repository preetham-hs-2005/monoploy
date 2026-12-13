import type { SpecialSpaceKind } from "./boardSymbols";

const marks: Record<SpecialSpaceKind, string> = {
  go: "→",
  chance: "?",
  chest: "",
  jail: "",
  "go-to-jail": "↳",
  parking: "P",
  "income-tax": "",
  "luxury-tax": "",
};

export function SpecialSpaceMark({ kind }: { kind: SpecialSpaceKind }) {
  return (
    <span className="space-mark" data-mark={kind} aria-hidden="true">
      <span className="space-mark-glyph">{marks[kind]}</span>
    </span>
  );
}
