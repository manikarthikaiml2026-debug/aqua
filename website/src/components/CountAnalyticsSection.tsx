import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const UP_COLOR = '#15803d';
const DOWN_COLOR = '#dc2626';
const FLAT_COLOR = '#4a3423';
const LINE_COLORS = ['#4a3423', '#b88933', '#7a542e', '#9a6b1f', '#63412c', '#2f5233'];
const RANGE_KEYS: AnalyticsRange[] = ['10d', '7d', '1m', '1y', 'date', 'custom'];

function formatDisplayDate(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split('-');
    return `${m}/${y}`;
  }
  return iso;
}

function getDeltaStats(current: number, previous?: number) {
  if (previous === undefined || previous <= 0) {
    return { diff: 0, pctText: '0.0%', color: FLAT_COLOR };
  }
  const diff = current - previous;
  const pct = (diff / previous) * 100;
  if (diff > 0) return { diff, pctText: `+${pct.toFixed(1)}%`, color: UP_COLOR };
  if (diff < 0) return { diff, pctText: `${pct.toFixed(1)}%`, color: DOWN_COLOR };
  return { diff: 0, pctText: '0.0%', color: FLAT_COLOR };
}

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
    ? `${formatDisplayDate(analytics.meta.startDate)} → ${formatDisplayDate(analytics.meta.endDate)}`
    : '';

  const width = 600;
  const barHeight = 240;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 36;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.15 : 500;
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

  const selectedBarIdx = selectedBarDate
    ? dateBars.findIndex((d) => d.date === selectedBarDate)
    : dateBars.length - 1;
  const selectedBarPoint = selectedBarIdx >= 0 ? dateBars[selectedBarIdx] : undefined;
  const selectedBarPrev = selectedBarIdx > 0 ? dateBars[selectedBarIdx - 1] : undefined;
  const selectedBarMeta = selectedBarPoint
    ? getDeltaStats(selectedBarPoint.price, selectedBarPrev?.price)
    : null;
  const overallBarMeta =
    dateBars.length >= 2
      ? getDeltaStats(dateBars[dateBars.length - 1].price, dateBars[0].price)
      : null;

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
            {t('pricesOnDate', { date: formatDisplayDate(analytics.meta.searchedDate) })}
          </h3>
          {analytics.meta.exactDateMatch === false && countBars[0]?.latestDate && (
            <div style={{ fontSize: 12.5, color: 'var(--warning)', fontWeight: 600 }}>
              {t('carriedForwardNote', { date: formatDisplayDate(countBars[0].latestDate) })}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {overallBarMeta && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: overallBarMeta.color,
                  background:
                    overallBarMeta.diff > 0
                      ? '#dcfce7'
                      : overallBarMeta.diff < 0
                        ? '#fee2e2'
                        : 'var(--surface)',
                  padding: '3px 8px',
                  borderRadius: 999,
                }}
              >
                {overallBarMeta.diff > 0 ? '▲ ' : overallBarMeta.diff < 0 ? '▼ ' : ''}
                {overallBarMeta.pctText}
              </span>
            )}
            {selectedBarPoint && selectedBarMeta && (
              <span style={{ fontSize: 12.5, fontWeight: 700, color: selectedBarMeta.color }}>
                {formatDisplayDate(selectedBarPoint.date)}: ₹{selectedBarPoint.price} ({selectedBarMeta.pctText})
              </span>
            )}
          </div>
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
          <svg width="100%" viewBox={`0 0 ${width} ${barHeight}`} style={{ maxHeight: 260 }}>
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
              return (
                <g key={frac}>
                  <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e3d5ba" />
                  <text x={6} y={y + 4} fontSize="11" fill="#6e5d4f">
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
              const dateLabel = formatDisplayDate(pt.date);
              const prevPrice = idx > 0 ? dateBars[idx - 1].price : undefined;
              const { color: barColor, pctText } = getDeltaStats(pt.price, prevPrice);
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
                    fill={barColor}
                    stroke={isSelected ? '#2a1e16' : 'none'}
                    strokeWidth={isSelected ? 2 : 0}
                  />
                  {dateBars.length <= 12 && (
                    <>
                      <text
                        x={x + barW / 2}
                        y={Math.max(12, y - 16)}
                        fontSize="10.5"
                        fontWeight="700"
                        fill={barColor}
                        textAnchor="middle"
                      >
                        ₹{pt.price}
                      </text>
                      {idx > 0 && (
                        <text
                          x={x + barW / 2}
                          y={Math.max(22, y - 5)}
                          fontSize="9"
                          fontWeight="700"
                          fill={barColor}
                          textAnchor="middle"
                        >
                          {pctText}
                        </text>
                      )}
                    </>
                  )}
                  {showTick && (
                    <text
                      x={x + barW / 2}
                      y={barHeight - 10}
                      fontSize="8.5"
                      fontWeight="700"
                      fill={isSelected ? barColor : '#4a3423'}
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
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e3d5ba" />
                    <text x={6} y={y + 4} fontSize="11" fill="#6e5d4f">
                      ₹{labelVal}
                    </text>
                  </g>
                );
              })}

              {series.map((s, sIdx) => {
                if (s.points.length === 0) return null;
                const baseColor = LINE_COLORS[sIdx % LINE_COLORS.length];
                const singleSeriesMode = series.filter((x) => x.points.length > 0).length === 1;
                const poly = s.points
                  .map((pt, idx) => `${getX(idx, s.points.length)},${getY(pt.price)}`)
                  .join(' ');
                return (
                  <g key={s.count}>
                    {singleSeriesMode && s.points.length > 1 ? (
                      s.points.slice(1).map((pt, idx) => {
                        const prev = s.points[idx];
                        const segColor =
                          pt.price > prev.price
                            ? UP_COLOR
                            : pt.price < prev.price
                              ? DOWN_COLOR
                              : FLAT_COLOR;
                        return (
                          <line
                            key={`${s.count}-seg-${pt.date}`}
                            x1={getX(idx, s.points.length)}
                            y1={getY(prev.price)}
                            x2={getX(idx + 1, s.points.length)}
                            y2={getY(pt.price)}
                            stroke={segColor}
                            strokeWidth="2.8"
                          />
                        );
                      })
                    ) : (
                      <polyline fill="none" stroke={baseColor} strokeWidth="2.4" points={poly} />
                    )}
                    {s.points.length <= 31 &&
                      s.points.map((pt, idx) => {
                        const prev = idx > 0 ? s.points[idx - 1].price : undefined;
                        const dotColor =
                          prev === undefined
                            ? baseColor
                            : pt.price > prev
                              ? UP_COLOR
                              : pt.price < prev
                                ? DOWN_COLOR
                                : baseColor;
                        return (
                          <circle
                            key={`${s.count}-${pt.date}`}
                            cx={getX(idx, s.points.length)}
                            cy={getY(pt.price)}
                            r="3.2"
                            fill={dotColor}
                          />
                        );
                      })}
                  </g>
                );
              })}

              {sampleDates.length > 0 && (
                <>
                  <text x={padLeft} y={lineHeight - 6} fontSize="10.5" fill="#6e5d4f">
                    {formatDisplayDate(sampleDates[0])}
                  </text>
                  <text x={padLeft + plotW / 2 - 28} y={lineHeight - 6} fontSize="10.5" fill="#6e5d4f">
                    {sampleDates[Math.floor(sampleDates.length / 2)]
                      ? formatDisplayDate(sampleDates[Math.floor(sampleDates.length / 2)])
                      : ''}
                  </text>
                  <text x={width - padRight - 64} y={lineHeight - 6} fontSize="10.5" fill="#6e5d4f">
                    {formatDisplayDate(sampleDates[sampleDates.length - 1])}
                  </text>
                </>
              )}
            </svg>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {series.map((s, idx) => {
                const firstPrice = s.points[0]?.price;
                const { diff, pctText, color } = getDeltaStats(s.latest, firstPrice);
                return (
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
                      {s.count}c:{' '}
                      <strong style={{ color }}>
                        ₹{s.latest} {diff > 0 ? '▲' : diff < 0 ? '▼' : ''} {pctText}
                      </strong>{' '}
                      (₹{s.min}–₹{s.max})
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
