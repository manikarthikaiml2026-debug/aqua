export interface StateBarPoint {
  region: string;
  stateName: string;
  latestPrice: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  updateCount: number;
  latestDate: string | null;
}

export interface StateLineSeries {
  region: string;
  points: Array<{ date: string; price: number }>;
  min: number;
  max: number;
  latest: number;
}

const LINE_COLORS = [
  '#0f766e',
  '#ea580c',
  '#0284c7',
  '#7c3aed',
  '#dc2626',
  '#16a34a',
  '#d97706',
  '#475569',
];

export function StatePriceBarChart({
  bars,
  selectedRegion,
  onSelectRegion,
}: {
  bars: StateBarPoint[];
  selectedRegion: string;
  onSelectRegion: (region: string) => void;
}) {
  const width = 600;
  const height = 220;
  const padLeft = 44;
  const padRight = 14;
  const padTop = 24;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const prices = bars.map((b) => b.latestPrice).filter((p) => p > 0);
  const maxVal = prices.length ? Math.max(...prices) * 1.12 : 500;
  const count = Math.max(1, bars.length);
  const slotW = plotW / count;
  const barW = Math.min(42, slotW * 0.6);

  return (
    <div className="card stack">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>Bar Graph · State-Wise Prices</h3>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Click a bar to filter</span>
      </div>

      <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ maxHeight: 240 }}>
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + frac * plotH;
          const labelVal = Math.round(maxVal * (1 - frac));
          return (
            <g key={frac}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" />
              <text x={4} y={y + 4} fontSize="11" fill="#64748b">
                ₹{labelVal}
              </text>
            </g>
          );
        })}

        {bars.map((bar, idx) => {
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const barH = maxVal > 0 ? Math.max(2, (bar.latestPrice / maxVal) * plotH) : 2;
          const y = padTop + plotH - barH;
          const isSelected = selectedRegion === 'ALL' || selectedRegion === bar.region;
          const fill =
            selectedRegion === bar.region
              ? 'var(--accent)'
              : isSelected
                ? 'var(--primary)'
                : '#94a3b8';

          return (
            <g
              key={bar.region}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelectRegion(selectedRegion === bar.region ? 'ALL' : bar.region)}
            >
              <rect x={x} y={y} width={barW} height={barH} rx={5} fill={fill} />
              {bar.latestPrice > 0 && (
                <text
                  x={x + barW / 2}
                  y={Math.max(13, y - 5)}
                  fontSize="11"
                  fontWeight="700"
                  fill="#0f172a"
                  textAnchor="middle"
                >
                  ₹{bar.latestPrice}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={height - 10}
                fontSize="11.5"
                fontWeight="700"
                fill={selectedRegion === bar.region ? 'var(--accent)' : '#334155'}
                textAnchor="middle"
              >
                {bar.region}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {bars.map((b) => (
          <button
            key={b.region}
            type="button"
            className={`pill ${selectedRegion === b.region ? 'accent-active' : ''}`}
            onClick={() => onSelectRegion(selectedRegion === b.region ? 'ALL' : b.region)}
          >
            {b.region}: ₹{b.latestPrice} ({b.updateCount}d)
          </button>
        ))}
      </div>
    </div>
  );
}

export function StatePriceLineChart({
  series,
  rangeLabel,
}: {
  series: StateLineSeries[];
  rangeLabel: string;
}) {
  const width = 600;
  const height = 225;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allPrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minVal = allPrices.length ? Math.min(...allPrices) - 10 : 100;
  const maxVal = allPrices.length ? Math.max(...allPrices) + 10 : 500;
  const range = Math.max(1, maxVal - minVal);

  const getX = (idx: number, total: number) => padLeft + (idx / Math.max(1, total - 1)) * plotW;
  const getY = (price: number) => padTop + plotH - ((price - minVal) / range) * plotH;

  const sampleDates =
    series.find((s) => s.points.length > 0)?.points.map((p) => p.date) ?? [];

  return (
    <div className="card stack">
      <h3 style={{ margin: 0, fontSize: 16 }}>Line Graph · Update Trend ({rangeLabel})</h3>

      {allPrices.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>
          No price updates found for this filter range.
        </div>
      ) : (
        <>
          <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ maxHeight: 245 }}>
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
              const color = LINE_COLORS[sIdx % LINE_COLORS.length];
              const poly = s.points
                .map((pt, idx) => `${getX(idx, s.points.length)},${getY(pt.price)}`)
                .join(' ');
              return (
                <g key={s.region}>
                  <polyline fill="none" stroke={color} strokeWidth="2.5" points={poly} />
                  {s.points.length <= 31 &&
                    s.points.map((pt, idx) => (
                      <circle
                        key={`${s.region}-${pt.date}`}
                        cx={getX(idx, s.points.length)}
                        cy={getY(pt.price)}
                        r="3"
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
                <text x={padLeft + plotW / 2 - 28} y={height - 6} fontSize="11" fill="#64748b">
                  {sampleDates[Math.floor(sampleDates.length / 2)] || ''}
                </text>
                <text x={width - padRight - 70} y={height - 6} fontSize="11" fill="#64748b">
                  {sampleDates[sampleDates.length - 1]}
                </text>
              </>
            )}
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {series.map((s, idx) => (
              <div
                key={s.region}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    background: LINE_COLORS[idx % LINE_COLORS.length],
                  }}
                />
                <span>
                  {s.region}: ₹{s.latest} (₹{s.min}–₹{s.max})
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
