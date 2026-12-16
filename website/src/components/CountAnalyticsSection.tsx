import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const LINE_COLORS = ['#0f766e', '#ea580c', '#0284c7', '#7c3aed', '#dc2626', '#16a34a'];
const RANGE_KEYS: AnalyticsRange[] = ['10d', '7d', '1m', '1y', 'date', 'custom'];

interface CountAnalyticsSectionProps {
  analytics: PriceAnalyticsPayload | null;
  activeRange: AnalyticsRange;
  selectedCounts: number[];
  loading?: boolean;
  onSelectRange: (range: AnalyticsRange, customStart?: string, customEnd?: string) => void;
  onToggleCount: (count: number) => void;
}

export function CountAnalyticsSection({
  analytics,
  activeRange,
  selectedCounts,
  loading,
  onSelectRange,
  onToggleCount,
}: CountAnalyticsSectionProps) {
  const { t } = useTranslation();
  const [showCustomInputs, setShowCustomInputs] = useState(activeRange === 'custom');
  const [showDateInput, setShowDateInput] = useState(activeRange === 'date');
  const [singleDate, setSingleDate] = useState(new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 9 * 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const bars = analytics?.countBars ?? [];
  const series = analytics?.lineSeries ?? [];
  const windowLabel = analytics?.meta
    ? `${analytics.meta.startDate} → ${analytics.meta.endDate}`
    : '';

  const width = 600;
  const barHeight = 220;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = bars.map((b) => b.latestPrice).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.12 : 500;
  const slotW = plotW / Math.max(1, bars.length);
  const barW = Math.min(42, slotW * 0.6);

  const lineHeight = 225;
  const linePlotH = lineHeight - padTop - padBottom;
  const allLinePrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minLineVal = allLinePrices.length ? Math.min(...allLinePrices) - 10 : 100;
  const maxLineVal = allLinePrices.length ? Math.max(...allLinePrices) + 10 : 500;
  const lineRange = Math.max(1, maxLineVal - minLineVal);

  const getX = (idx: number, total: number) =>
    padLeft + (idx / Math.max(1, total - 1)) * plotW;
  const getY = (price: number) =>
    padTop + linePlotH - ((price - minLineVal) / lineRange) * linePlotH;

  const sampleDates =
    series.find((s) => s.points.length > 0)?.points.map((p) => p.date) ?? [];

  const handleRangeClick = (key: AnalyticsRange) => {
    if (key === 'custom') {
      setShowCustomInputs(true);
      setShowDateInput(false);
      return;
    }
    if (key === 'date') {
      setShowDateInput(true);
      setShowCustomInputs(false);
      return;
    }
    setShowCustomInputs(false);
    setShowDateInput(false);
    onSelectRange(key);
  };

  const handleSearchSingleDate = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(singleDate)) {
      window.alert('Please enter a date in YYYY-MM-DD format.');
      return;
    }
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      window.alert('Please enter dates in YYYY-MM-DD format.');
      return;
    }
    onSelectRange('custom', startDate, endDate);
  };

  return (
    <div className="stack">
      <div className="card stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>{t('priceAnalytics')}</h3>
          {loading && (
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>
              {t('loading')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {RANGE_KEYS.map((key) => {
            const active =
              (activeRange === key && !showCustomInputs && !showDateInput) ||
              (key === 'custom' && showCustomInputs) ||
              (key === 'date' && showDateInput);
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleRangeClick(key)}
                className={`pill ${active ? 'active' : ''}`}
              >
                {t(`range_${key}`)}
              </button>
            );
          })}
        </div>

        {showDateInput && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input
              className="input"
              style={{ width: 175 }}
              type="date"
              value={singleDate}
              onChange={(e) => setSingleDate(e.target.value)}
            />
            <button type="button" className="btn btn-primary" onClick={handleSearchSingleDate}>
              {t('searchDateBtn')}
            </button>
          </div>
        )}

        {showCustomInputs && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input
              className="input"
              style={{ width: 165 }}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <input
              className="input"
              style={{ width: 165 }}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
            <button type="button" className="btn btn-primary" onClick={handleApplyCustom}>
              {t('applyRange')}
            </button>
          </div>
        )}
      </div>

      {/* Searched Particular Date Price Summary */}
      {analytics?.meta?.range === 'date' && analytics.meta.searchedDate && (
        <div className="card stack">
          <h3 style={{ margin: 0, fontSize: 16 }}>
            {t('pricesOnDate', { date: analytics.meta.searchedDate })}
          </h3>
          {analytics.meta.exactDateMatch === false && bars[0]?.latestDate && (
            <div style={{ fontSize: 12.5, color: 'var(--warning)', fontWeight: 600 }}>
              {t('carriedForwardNote', { date: bars[0].latestDate })}
            </div>
          )}
          {bars.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No price records on or before {analytics.meta.searchedDate}.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {bars.map((b) => (
                <div
                  key={b.count}
                  style={{
                    background: 'var(--primary-light)',
                    color: 'var(--primary-dark)',
                    padding: '6px 12px',
                    borderRadius: 10,
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {b.count}c: ₹{b.latestPrice}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* First: Bar Graph (Karnataka Count-Wise Prices) */}
      <div className="card stack">
        <h3 style={{ margin: 0, fontSize: 16 }}>{t('barGraphTitle')}</h3>
        {bars.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
            No price records in this period.
          </div>
        ) : (
          <svg width="100%" viewBox={`0 0 ${width} ${barHeight}`} style={{ maxHeight: 240 }}>
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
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
              const h = maxBarVal > 0 ? Math.max(2, (bar.latestPrice / maxBarVal) * barPlotH) : 2;
              const y = padTop + barPlotH - h;
              const selected = selectedCounts.includes(bar.count);
              return (
                <g
                  key={bar.count}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onToggleCount(bar.count)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={5}
                    fill={selected ? 'var(--accent)' : 'var(--primary)'}
                  />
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
                  <text
                    x={x + barW / 2}
                    y={barHeight - 10}
                    fontSize="11.5"
                    fontWeight="700"
                    fill={selected ? 'var(--accent)' : '#334155'}
                    textAnchor="middle"
                  >
                    {bar.count}c
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Below Bar Graph: Line Graph (Price Trend) */}
      <div className="card stack">
        <h3 style={{ margin: 0, fontSize: 16 }}>
          {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
        </h3>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(bars.length > 0 ? bars.map((b) => b.count) : [100, 90, 80]).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onToggleCount(cnt)}
              className={`pill ${selectedCounts.includes(cnt) ? 'active' : ''}`}
            >
              {cnt}c
            </button>
          ))}
        </div>

        {allLinePrices.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
            No trend data for selected counts.
          </div>
        ) : (
          <>
            <svg width="100%" viewBox={`0 0 ${width} ${lineHeight}`} style={{ maxHeight: 245 }}>
              {[0, 0.5, 1].map((frac) => {
                const y = padTop + frac * linePlotH;
                const labelVal = Math.round(maxLineVal - frac * lineRange);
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
                  <g key={s.count}>
                    <polyline fill="none" stroke={color} strokeWidth="2.5" points={poly} />
                    {s.points.length <= 31 &&
                      s.points.map((pt, idx) => (
                        <circle
                          key={`${s.count}-${pt.date}`}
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
                  <text x={padLeft} y={lineHeight - 6} fontSize="11" fill="#64748b">
                    {sampleDates[0]}
                  </text>
                  <text x={padLeft + plotW / 2 - 28} y={lineHeight - 6} fontSize="11" fill="#64748b">
                    {sampleDates[Math.floor(sampleDates.length / 2)] || ''}
                  </text>
                  <text x={width - padRight - 70} y={lineHeight - 6} fontSize="11" fill="#64748b">
                    {sampleDates[sampleDates.length - 1]}
                  </text>
                </>
              )}
            </svg>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {series.map((s, idx) => (
                <div
                  key={s.count}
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
                    {s.count}c: ₹{s.latest} (₹{s.min}–₹{s.max})
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
