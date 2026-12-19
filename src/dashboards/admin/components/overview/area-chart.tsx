import { formatShortDate, formatMinorCurrency, formatCount } from "./format";
import type { TrendPoint } from "./types";

const WIDTH = 600;
const HEIGHT = 240;
const PAD = { top: 16, right: 10, bottom: 26, left: 10 };

export function AreaChart({
  points,
  gradientId,
  ariaLabel,
}: {
  points: TrendPoint[];
  gradientId: string;
  ariaLabel: string;
}) {
  const values = points.map((point) => point.value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const count = points.length;
  const x = (index: number) =>
    count <= 1 ? PAD.left + innerWidth / 2 : PAD.left + (index / (count - 1)) * innerWidth;
  const y = (value: number) => PAD.top + ((max - value) / (max - min || 1)) * innerHeight;
  const baseline = y(0);

  const line = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`)
    .join(" ");
  const area =
    count > 0
      ? `${line} L${x(count - 1).toFixed(1)},${baseline} L${x(0).toFixed(1)},${baseline} Z`
      : "";

  const labelIndexes = count <= 2 ? values.map((_, i) => i) : [0, Math.floor((count - 1) / 2), count - 1];
  const total = values.reduce((sum, value) => sum + value, 0);
  const format = gradientId === "grad-payments" ? formatMinorCurrency : formatCount;
  const summary = `${ariaLabel}. الإجمالي ${format(total)}. أعلى قيمة ${format(values.length ? Math.max(...values) : null)}.`;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      className="h-[220px] w-full sm:h-[260px]"
      role="img"
      aria-label={summary}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((ratio) => (
        <line
          key={ratio}
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={y(min + (max - min) * ratio)}
          y2={y(min + (max - min) * ratio)}
          stroke="#e2e8f0"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      ))}
      {area && <path d={area} fill={`url(#${gradientId})`} />}
      {count > 1 && (
        <path
          d={line}
          fill="none"
          stroke="#047857"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {points.map((point, index) => (
        <circle
          key={`${point.label}-${index}`}
          cx={x(index)}
          cy={y(point.value)}
          r={count > 1 ? 2.5 : 4}
          fill="#047857"
        />
      ))}
      {labelIndexes.map((index) =>
        points[index] ? (
          <text
            key={`label-${index}`}
            x={x(index)}
            y={HEIGHT - 8}
            textAnchor={index === 0 ? "start" : index === count - 1 ? "end" : "middle"}
            fontSize={11}
            fill="#64748b"
            fontFamily="inherit"
          >
            {formatShortDate(points[index].label)}
          </text>
        ) : null,
      )}
    </svg>
  );
}