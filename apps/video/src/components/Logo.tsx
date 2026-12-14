import { brand } from "../theme";

/**
 * The mark from the icon brief: a link that branches into three choices,
 * one selected. Drawn in SVG; `progress` (0 to 1) draws it on.
 */
export function Logo({ size, progress = 1 }: { size: number; progress?: number }) {
  const p = Math.max(0, Math.min(1, progress));
  const path = (d: string, color: string, delay: number) => {
    const t = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
    return (
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={9}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - t}
      />
    );
  };
  const dot = (cx: number, cy: number, color: string, delay: number, selected = false) => {
    const t = Math.max(0, Math.min(1, (p - delay) / (1 - delay)));
    return (
      <g opacity={t}>
        {selected && (
          <circle cx={cx} cy={cy} r={21} fill="none" stroke={color} strokeWidth={4} opacity={0.6} />
        )}
        <circle cx={cx} cy={cy} r={13} fill={color} />
      </g>
    );
  };
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <rect x={6} y={6} width={188} height={188} rx={44} fill="url(#bg)" />
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={brand.indigo} />
          <stop offset="1" stopColor={brand.night} />
        </linearGradient>
      </defs>
      {path("M40 100 H95", brand.text, 0)}
      {path("M95 100 C120 100 120 60 145 60", brand.blue, 0.25)}
      {path("M95 100 H145", brand.orange, 0.3)}
      {path("M95 100 C120 100 120 140 145 140", brand.violet, 0.35)}
      {dot(155, 60, brand.blue, 0.6, true)}
      {dot(155, 100, brand.orange, 0.65)}
      {dot(155, 140, brand.violet, 0.7)}
    </svg>
  );
}
