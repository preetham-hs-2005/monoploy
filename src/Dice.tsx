import type { CSSProperties } from "react";
import { ROLL_MS } from "./motion";

const faces = [
  [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8],
];
const orientations = [
  [0, 0], [0, -90], [-90, 0], [90, 0], [0, 90], [0, 180],
];

function Die({ value, previous, side }: { value: number; previous: number; side: number }) {
  const [pitch, yaw] = orientations[value - 1] ?? orientations[0];
  const [startPitch, startYaw] = orientations[previous - 1] ?? orientations[0];
  const style = {
    "--die-side": side,
    "--die-pitch": `${pitch}deg`,
    "--die-yaw": `${yaw}deg`,
    "--die-start-pitch": `${startPitch}deg`,
    "--die-start-yaw": `${startYaw}deg`,
  } as CSSProperties;
  return (
    <div className="die-stage" style={style} aria-hidden="true">
      <div className="die-shadow" />
      <div className="die-travel">
        <div className="die-tilt">
          <div className="die-cube">
            {faces.map((pips, index) => (
              <span className={`die-face die-face-${index + 1}`} key={index}>
                {pips.map((pip) => <i key={pip} style={{ gridArea: `${Math.floor(pip / 3) + 1} / ${pip % 3 + 1}` }} />)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Dice({ values, roll, rolling, onRoll, rollLabel }: {
  values?: number[] | null;
  roll: { id: string; previous?: number[] | null } | null;
  rolling: boolean;
  onRoll?: () => void;
  rollLabel: string;
}) {
  return (
    <div className={`dice-pair physical-dice large-dice ${roll ? "dice-playback" : ""} ${rolling ? "is-rolling" : ""}`}
      aria-label={rolling ? "Rolling dice" : values ? `Dice: ${values.join(" and ")}` : "Dice ready"}
      style={{ "--roll-duration": `${ROLL_MS}ms` } as CSSProperties}>
      <Die key={`left-${roll?.id ?? "still"}`} value={values?.[0] ?? 1} previous={roll?.previous?.[0] ?? 1} side={-1} />
      <Die key={`right-${roll?.id ?? "still"}`} value={values?.[1] ?? 1} previous={roll?.previous?.[1] ?? 1} side={1} />
      {onRoll && (
        <button type="button" className="dice-roll-target" onClick={onRoll}>
          <span>{rollLabel}</span>
        </button>
      )}
    </div>
  );
}
