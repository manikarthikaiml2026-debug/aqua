import { TrendSeries } from '../types';

const SERIES_COLORS = ['#0f766e', '#ea580c', '#0284c7', '#7c3aed', '#dc2626'];

export function TrendChart({
  series,
  selectedCounts,
  availableCounts,
  onToggleCount,
}: {
  series: TrendSeries[];
  selectedCounts: number[];
  availableCounts: number[];
  onToggleCount: (count: number) => void;
}) {
  const width = 560;
  const height = 220;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;

  const allPrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minVal = allPrices.length ? Math.min(...allPrices) - 10 : 100;
  const maxVal = allPrices.length ? Math.max(...allPrices) + 10 : 500;
  const range = Math.max(1, maxVal - minVal);

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number, total: number) => padLeft + (idx / Math.max(1, total - 1)) * plotW;
  const getY = (price: number) => padTop + plotH - ((price - minVal) / range) * plotH;

  const sampleDates =
    series.find((s) => s.points.length > 0)?.points.map((p) => p.date.slice(5)) ?? [];

  return (
    <div className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {availableCounts.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onToggleCount(c)}
            className={`pill ${selectedCounts.includes(c) ? 'active' : ''}`}
          >
            {c}c
          </button>
        ))}
      </div>

      <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ maxHeight: 240 }}>
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + frac * plotH;
          const labelVal = Math.round(maxVal - frac * range);
          return (
            <g key={frac}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" />
              <text x={4} y={y + 4} fontSize="11" fill="#64748b">
                ₹{labelVal}
              </text>
            </g>
          );
        })}

        {series.map((s, sIdx) => {
          if (s.points.length === 0) return null;
          const color = SERIES_COLORS[sIdx % SERIES_COLORS.length];
          const pointsStr = s.points
            .map((pt, idx) => `${getX(idx, s.points.length)},${getY(pt.price)}`)
            .join(' ');
          return (
            <g key={s.count}>
              <polyline fill="none" stroke={color} strokeWidth="2.5" points={pointsStr} />
              {s.points.map((pt, idx) => (
                <circle
                  key={`${s.count}-${pt.date}`}
                  cx={getX(idx, s.points.length)}
                  cy={getY(pt.price)}
                  r="3.5"
                  fill={color}
                />
              ))}
            </g>
          );
        })}

        {sampleDates.length > 0 && (
          <>
            <text x={padLeft} y={height - 6} fontSize="11" fill="#64748b">
              {sampleDates[0]}
            </text>
            <text x={padLeft + plotW / 2 - 14} y={height - 6} fontSize="11" fill="#64748b">
              {sampleDates[Math.floor(sampleDates.length / 2)] || ''}
            </text>
            <text x={width - padRight - 32} y={height - 6} fontSize="11" fill="#64748b">
              {sampleDates[sampleDates.length - 1]}
            </text>
          </>
        )}
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8 }}>
        {series.map((s, idx) => (
          <div key={s.count} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                background: SERIES_COLORS[idx % SERIES_COLORS.length],
              }}
            />
            <span>
              {s.count}c: ₹{s.latest} (₹{s.min}–₹{s.max})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
