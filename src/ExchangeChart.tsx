import type { CSSProperties } from "react";

// The series is drawn for the Companies board and uses no market data.
const candles: readonly [open: number, close: number, low: number, high: number, volume: number][] = [
  [20, 16, 12, 24, 8], [17, 25, 14, 29, 13], [25, 28, 22, 32, 9],
  [28, 20, 17, 32, 15], [21, 29, 18, 33, 12], [29, 38, 26, 42, 19],
  [37, 42, 32, 46, 13], [43, 37, 33, 47, 10], [37, 32, 29, 41, 14],
  [31, 45, 28, 49, 22], [45, 51, 43, 55, 15], [50, 46, 44, 54, 9],
  [47, 58, 44, 62, 18], [57, 64, 53, 67, 21], [63, 55, 51, 67, 14],
  [56, 50, 45, 60, 12], [50, 61, 47, 65, 17], [62, 70, 60, 75, 20],
  [70, 77, 67, 81, 17], [78, 73, 70, 84, 11], [74, 84, 70, 89, 21],
  [85, 79, 74, 90, 15], [79, 90, 76, 94, 23], [90, 87, 83, 96, 12],
  [88, 95, 86, 99, 19],
];

export function ExchangeChart() {
  return (
    <div className="exchange-chart" aria-hidden="true">
      {candles.map(([open, close, low, high, volume], index) => (
        <span className="exchange-candle" key={index} data-falling={close < open || undefined}
          style={{
            "--wick-top": `${77 - high * .72}%`,
            "--wick-height": `${(high - low) * .72}%`,
            "--body-top": `${77 - Math.max(open, close) * .72}%`,
            "--body-height": `${Math.abs(close - open) * .72}%`,
            "--volume-height": `${volume * .82}%`,
          } as CSSProperties}>
          <i /><i /><i />
        </span>
      ))}
    </div>
  );
}
