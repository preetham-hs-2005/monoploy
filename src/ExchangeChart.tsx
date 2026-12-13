import type { CSSProperties } from "react";

// The series is drawn for the Companies board and uses no market data.
const candles: readonly [open: number, close: number, low: number, high: number][] = [
  [20, 16, 12, 24], [17, 25, 14, 29], [25, 28, 22, 32],
  [28, 20, 17, 32], [21, 29, 18, 33], [29, 38, 26, 42],
  [37, 42, 32, 46], [43, 37, 33, 47], [37, 32, 29, 41],
  [31, 45, 28, 49], [45, 51, 43, 55], [50, 46, 44, 54],
  [47, 58, 44, 62], [57, 64, 53, 67], [63, 55, 51, 67],
  [56, 50, 45, 60], [50, 61, 47, 65], [62, 70, 60, 75],
  [70, 77, 67, 81], [78, 73, 70, 84], [74, 84, 70, 89],
  [85, 79, 74, 90], [79, 90, 76, 94], [90, 87, 83, 96],
  [88, 95, 86, 99],
];

export function ExchangeChart() {
  return (
    <div className="exchange-chart" aria-hidden="true">
      {candles.map(([open, close, low, high], index) => (
        <span className="exchange-candle" key={index} data-falling={close < open || undefined}
          style={{
            "--wick-top": `${77 - high * .72}%`,
            "--wick-height": `${(high - low) * .72}%`,
            "--body-top": `${77 - Math.max(open, close) * .72}%`,
            "--body-height": `${Math.abs(close - open) * .72}%`,
          } as CSSProperties}>
          <i className="exchange-wick" />
          <i className="exchange-candle-body" />
        </span>
      ))}
    </div>
  );
}
