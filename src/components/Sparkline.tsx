'use client';

export function Sparkline({
  data,
  positive = true,
  width = 88,
  height = 28,
}: {
  data?: number[];
  positive?: boolean;
  width?: number;
  height?: number;
}) {
  const pts = data && data.length >= 2 ? data : [1, 1];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const stroke = positive ? '#0ECB81' : '#F6465D';
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * width;
      const y = height - 2 - ((v - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}
