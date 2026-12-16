import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const LINE_COLORS = ['#1b2428', '#9a3412', '#1e3a5f', '#581c87', '#881337', '#14532d'];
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

  const [barFocusCount, setBarFocusCount] = useState<number>(selectedCounts[0] ?? 100);
  const [selectedBarDate, setSelectedBarDate] = useState<string | null>(null);

  const countBars = analytics?.countBars ?? [];
  const series = analytics?.lineSeries ?? [];
  const availableCounts =
    countBars.length > 0 ? countBars.map((b) => b.count) : [30, 40, 50, 60, 70, 80, 90, 100];

  const activeBarSeries =
    series.find((s) => s.count === barFocusCount && s.points.length > 0) ||
    series.find((s) => s.points.length > 0);
  const dateBars = activeBarSeries?.points ?? [];
  const activeBarCount = activeBarSeries?.count ?? barFocusCount;

  const windowLabel = analytics?.meta
    ? `${analytics.meta.startDate} → ${analytics.meta.endDate}`
    : '';

  const width = 600;
  const barHeight = 225;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.12 : 500;
  const slotW = plotW / Math.max(1, dateBars.length);
  const barW = Math.min(40, Math.max(10, slotW * 0.62));
  const barLabelStep = Math.max(1, Math.ceil(dateBars.length / 10));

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
    setSelectedBarDate(null);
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
    setSelectedBarDate(null);
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      window.alert('Please enter dates in YYYY-MM-DD format.');
      return;
    }
    setSelectedBarDate(null);
    onSelectRange('custom', startDate, endDate);
  };

  const handlePickBarCount = (cnt: number) => {
    setBarFocusCount(cnt);
    setSelectedBarDate(null);
    if (!selectedCounts.includes(cnt)) {
      onToggleCount(cnt);
    }
  };

  const selectedBarPoint = selectedBarDate
    ? dateBars.find((d) => d.date === selectedBarDate)
    : dateBars[dateBars.length - 1];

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
          {analytics.meta.exactDateMatch === false && countBars[0]?.latestDate && (
            <div style={{ fontSize: 12.5, color: 'var(--warning)', fontWeight: 600 }}>
              {t('carriedForwardNote', { date: countBars[0].latestDate })}
            </div>
          )}
          {countBars.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No price records on or before {analytics.meta.searchedDate}.
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {countBars.map((b) => (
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

      {/* First: Bar Graph (Date-Wise Prices for Selected Count) */}
      <div className="card stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            {t('barGraphTitle')} ({activeBarCount}c)
          </h3>
          {selectedBarPoint && (
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent)' }}>
              {selectedBarPoint.date}: ₹{selectedBarPoint.price}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {availableCounts.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => handlePickBarCount(cnt)}
              className={`pill ${activeBarCount === cnt ? 'accent-active' : ''}`}
            >
              {cnt}c
            </button>
          ))}
        </div>

        {dateBars.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
            No date-wise price records in this period.
          </div>
        ) : (
          <svg width="100%" viewBox={`0 0 ${width} ${barHeight}`} style={{ maxHeight: 245 }}>
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
              return (
                <g key={frac}>
                  <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e3daca" />
                  <text x={4} y={y + 4} fontSize="11" fill="#5c554c">
                    ₹{labelVal}
                  </text>
                </g>
              );
            })}

            {dateBars.map((pt, idx) => {
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const h = maxBarVal > 0 ? Math.max(2, (pt.price / maxBarVal) * barPlotH) : 2;
              const y = padTop + barPlotH - h;
              const isSelected = selectedBarPoint?.date === pt.date;
              const showTick = idx % barLabelStep === 0 || idx === dateBars.length - 1;
              const dateLabel = pt.date.length >= 10 ? pt.date.slice(5) : pt.date;
              return (
                <g
                  key={pt.date}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedBarDate(pt.date)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={isSelected ? 'var(--accent)' : 'var(--primary)'}
                  />
                  {dateBars.length <= 14 && (
                    <text
                      x={x + barW / 2}
                      y={Math.max(13, y - 5)}
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#14181a"
                      textAnchor="middle"
                    >
                      ₹{pt.price}
                    </text>
                  )}
                  {showTick && (
                    <text
                      x={x + barW / 2}
                      y={barHeight - 10}
                      fontSize="10.5"
                      fontWeight="700"
                      fill={isSelected ? 'var(--accent)' : '#1b2428'}
                      textAnchor="middle"
                    >
                      {dateLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Below Bar Graph: Line Graph (Date-Wise Price Trend) */}
      <div className="card stack">
        <h3 style={{ margin: 0, fontSize: 16 }}>
          {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
        </h3>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {availableCounts.map((cnt) => (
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
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e3daca" />
                    <text x={4} y={y + 4} fontSize="11" fill="#5c554c">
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
                  <text x={padLeft} y={lineHeight - 6} fontSize="11" fill="#5c554c">
                    {sampleDates[0]}
                  </text>
                  <text x={padLeft + plotW / 2 - 28} y={lineHeight - 6} fontSize="11" fill="#5c554c">
                    {sampleDates[Math.floor(sampleDates.length / 2)] || ''}
                  </text>
                  <text x={width - padRight - 70} y={lineHeight - 6} fontSize="11" fill="#5c554c">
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
