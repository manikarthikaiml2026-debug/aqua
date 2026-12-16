import { MouseEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const UP_COLOR = '#15803d';
const DOWN_COLOR = '#dc2626';
const FLAT_COLOR = '#0d3b66';
const LINE_COLORS = ['#0d3b66', '#0284c7', '#06b6d4', '#0f766e', '#1d4ed8', '#0369a1'];
const RANGE_KEYS: AnalyticsRange[] = ['10d', '7d', '1m', '1y', 'date', 'custom'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDisplayDate(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [, m, d] = iso.split('-');
    return `${d}/${m}`;
  }
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [, m] = iso.split('-');
    return MONTH_NAMES[Number(m) - 1] ?? m;
  }
  return iso;
}

function formatDefaultCount(count: number): string {
  if (count === 30) return '20-30';
  if (count === 35) return '30-40';
  return String(count);
}

function getTrendColor(current: number, previous?: number): string {
  if (previous === undefined || previous <= 0) return FLAT_COLOR;
  if (current > previous) return UP_COLOR;
  if (current < previous) return DOWN_COLOR;
  return FLAT_COLOR;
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
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);

  const [pinnedLineDate, setPinnedLineDate] = useState<string | null>(null);
  const [hoveredLineDate, setHoveredLineDate] = useState<string | null>(null);

  const countBars = analytics?.countBars ?? [];
  const series = analytics?.lineSeries ?? [];
  const labelMap = new Map<number, string>();
  for (const b of countBars) {
    if (b.countLabel) labelMap.set(b.count, b.countLabel);
  }
  for (const s of series) {
    if (s.countLabel && !labelMap.has(s.count)) labelMap.set(s.count, s.countLabel);
  }
  const formatCount = (count: number): string =>
    labelMap.get(count) ?? formatDefaultCount(count);

  const availableCounts =
    countBars.length > 0
      ? [...countBars.map((b) => b.count)].sort((a, b) => b - a)
      : [100, 90, 80, 70, 60, 50, 40, 30];

  const activeBarSeries =
    series.find((s) => s.count === barFocusCount && s.points.length > 0) ||
    series.find((s) => s.points.length > 0);
  const dateBars = [...(activeBarSeries?.points ?? [])].reverse();
  const activeBarCount = activeBarSeries?.count ?? availableCounts[0] ?? barFocusCount;

  const windowLabel = analytics?.meta
    ? `${formatDisplayDate(analytics.meta.startDate)} → ${formatDisplayDate(analytics.meta.endDate)}`
    : '';

  const width = 600;
  const barHeight = 250;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 38;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.15 : 500;
  const slotW = plotW / Math.max(1, dateBars.length);
  const barW = Math.min(40, Math.max(10, slotW * 0.62));
  const barLabelStep = Math.max(1, Math.ceil(dateBars.length / 10));

  const lineHeight = 240;
  const linePlotH = lineHeight - padTop - padBottom;
  const allLinePrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minLineVal = allLinePrices.length ? Math.min(...allLinePrices) - 10 : 100;
  const maxLineVal = allLinePrices.length ? Math.max(...allLinePrices) + 10 : 500;
  const lineRange = Math.max(1, maxLineVal - minLineVal);

  const sampleDates = Array.from(
    new Set(series.flatMap((s) => s.points.map((p) => p.date)))
  ).sort();

  const getX = (idx: number, total: number) =>
    total <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (total - 1)) * plotW;
  const getY = (price: number) =>
    padTop + linePlotH - ((price - minLineVal) / lineRange) * linePlotH;

  const resetChartSelections = () => {
    setSelectedBarDate(null);
    setHoveredBarDate(null);
    setPinnedLineDate(null);
    setHoveredLineDate(null);
  };

  const handleRangeClick = (key: AnalyticsRange) => {
    resetChartSelections();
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
    resetChartSelections();
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      window.alert('Please enter dates in YYYY-MM-DD format.');
      return;
    }
    resetChartSelections();
    onSelectRange('custom', startDate, endDate);
  };

  const handlePickBarCount = (cnt: number) => {
    setBarFocusCount(cnt);
    setSelectedBarDate(null);
    setHoveredBarDate(null);
    if (!selectedCounts.includes(cnt)) {
      onToggleCount(cnt);
    }
  };

  const activeBarKey = hoveredBarDate ?? selectedBarDate;
  const selectedBarIdx = activeBarKey
    ? dateBars.findIndex((d) => d.date === activeBarKey)
    : dateBars.length > 0
      ? 0
      : -1;
  const selectedBarPoint = selectedBarIdx >= 0 ? dateBars[selectedBarIdx] : undefined;
  const selectedBarPrev =
    selectedBarIdx >= 0 && selectedBarIdx + 1 < dateBars.length
      ? dateBars[selectedBarIdx + 1]
      : undefined;
  const selectedBarColor = selectedBarPoint
    ? getTrendColor(selectedBarPoint.price, selectedBarPrev?.price)
    : FLAT_COLOR;

  const resolveSvgX = (e: MouseEvent<SVGSVGElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return padLeft;
    return ((e.clientX - rect.left) / rect.width) * width;
  };

  const resolveNearestBarDate = (svgX: number): string | null => {
    if (dateBars.length === 0) return null;
    const rawIdx = Math.floor((svgX - padLeft) / slotW);
    const clampedIdx = Math.max(0, Math.min(dateBars.length - 1, rawIdx));
    return dateBars[clampedIdx].date;
  };

  const resolveNearestLineDate = (svgX: number): string | null => {
    if (sampleDates.length === 0) return null;
    if (sampleDates.length === 1) return sampleDates[0];
    const ratio = (svgX - padLeft) / Math.max(1, plotW);
    const rawIdx = Math.round(ratio * (sampleDates.length - 1));
    const clampedIdx = Math.max(0, Math.min(sampleDates.length - 1, rawIdx));
    return sampleDates[clampedIdx];
  };

  const activeLineDate = hoveredLineDate ?? pinnedLineDate;
  const activeLineIdx = activeLineDate ? sampleDates.indexOf(activeLineDate) : -1;
  const activeLineEntries =
    activeLineDate && activeLineIdx >= 0
      ? series
          .map((s, sIdx) => {
            const pt = s.points.find((p) => p.date === activeLineDate);
            if (!pt) return null;
            return {
              count: s.count,
              price: pt.price,
              color: LINE_COLORS[sIdx % LINE_COLORS.length],
            };
          })
          .filter((x): x is { count: number; price: number; color: string } => Boolean(x))
      : [];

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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
              <span>{t('fromDate')}</span>
              <input
                className="input"
                style={{ width: 165 }}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
              <span>{t('toDate')}</span>
              <input
                className="input"
                style={{ width: 165 }}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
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
              No price records on or before {formatDisplayDate(analytics.meta.searchedDate)}.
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
                    fontSize: 14.5,
                    fontWeight: 800,
                  }}
                >
                  {formatCount(b.count)}c: ₹{b.latestPrice}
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
            {t('barGraphTitle')} ({formatCount(activeBarCount)}c)
          </h3>
          {selectedBarPoint && (
            <span
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: selectedBarColor,
                background: 'var(--primary-light)',
                padding: '4px 10px',
                borderRadius: 999,
              }}
            >
              {formatDisplayDate(selectedBarPoint.date)}: ₹{selectedBarPoint.price}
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
              {formatCount(cnt)}c
            </button>
          ))}
        </div>

        {dateBars.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
            No date-wise price records in this period.
          </div>
        ) : (
          <svg
            width="100%"
            viewBox={`0 0 ${width} ${barHeight}`}
            style={{ maxHeight: 270, cursor: 'pointer', display: 'block' }}
            onClick={(e) => {
              const targetDate = resolveNearestBarDate(resolveSvgX(e));
              if (targetDate) setSelectedBarDate(targetDate);
            }}
            onMouseMove={(e) => {
              const targetDate = resolveNearestBarDate(resolveSvgX(e));
              if (targetDate) setHoveredBarDate(targetDate);
            }}
            onMouseLeave={() => setHoveredBarDate(null)}
          >
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
              return (
                <g key={frac}>
                  <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#cbe7f5" />
                  <text x={4} y={y + 4} fontSize="11" fill="#476682">
                    ₹{labelVal}
                  </text>
                </g>
              );
            })}

            {dateBars.map((pt, idx) => {
              const slotX = padLeft + idx * slotW;
              const x = slotX + (slotW - barW) / 2;
              const h = maxBarVal > 0 ? Math.max(2, (pt.price / maxBarVal) * barPlotH) : 2;
              const y = padTop + barPlotH - h;
              const isSelected = selectedBarPoint?.date === pt.date;
              const showTick = idx % barLabelStep === 0 || idx === dateBars.length - 1;
              const dateLabel = formatDisplayDate(pt.date);
              const prevPrice = idx + 1 < dateBars.length ? dateBars[idx + 1].price : undefined;
              const barColor = getTrendColor(pt.price, prevPrice);
              return (
                <g key={pt.date}>
                  <rect
                    x={slotX}
                    y={0}
                    width={slotW}
                    height={barHeight}
                    fill="transparent"
                  />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={barColor}
                    stroke={isSelected ? '#082744' : 'none'}
                    strokeWidth={isSelected ? 2.4 : 0}
                  />
                  {dateBars.length <= 12 && (
                    <text
                      x={x + barW / 2}
                      y={Math.max(16, y - 8)}
                      fontSize="14"
                      fontWeight="800"
                      fill={barColor}
                      textAnchor="middle"
                    >
                      ₹{pt.price}
                    </text>
                  )}
                  {showTick && (
                    <text
                      x={x + barW / 2}
                      y={barHeight - 10}
                      fontSize="10"
                      fontWeight="700"
                      fill={isSelected ? barColor : '#476682'}
                      textAnchor="middle"
                    >
                      {dateLabel}
                    </text>
                  )}
                </g>
              );
            })}

            {selectedBarPoint && selectedBarIdx >= 0 && activeBarKey && (
              (() => {
                const centerX = padLeft + selectedBarIdx * slotW + slotW / 2;
                const tipW = 114;
                const tipH = 26;
                const tipX = Math.max(padLeft, Math.min(width - padRight - tipW, centerX - tipW / 2));
                const tipY = 4;
                return (
                  <g pointerEvents="none">
                    <rect
                      x={tipX}
                      y={tipY}
                      width={tipW}
                      height={tipH}
                      rx={8}
                      fill="#ffffff"
                      stroke="#0284c7"
                      strokeWidth="1.5"
                    />
                    <text
                      x={tipX + tipW / 2}
                      y={tipY + 17.5}
                      fontSize="13.5"
                      fontWeight="800"
                      fill="#082744"
                      textAnchor="middle"
                    >
                      {formatDisplayDate(selectedBarPoint.date)} · ₹{selectedBarPoint.price}
                    </text>
                  </g>
                );
              })()
            )}
          </svg>
        )}
      </div>

      {/* Below Bar Graph: Line Graph (Date-Wise Price Trend) */}
      <div className="card stack">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
          </h3>
          {activeLineDate && activeLineEntries.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span
                style={{
                  fontSize: 13.5,
                  fontWeight: 800,
                  color: '#082744',
                  background: 'var(--primary-light)',
                  padding: '3px 10px',
                  borderRadius: 999,
                }}
              >
                {formatDisplayDate(activeLineDate)}:{' '}
                {activeLineEntries.map((e) => `${formatCount(e.count)}c ₹${e.price}`).join(' · ')}
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {availableCounts.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onToggleCount(cnt)}
              className={`pill ${selectedCounts.includes(cnt) ? 'active' : ''}`}
            >
              {formatCount(cnt)}c
            </button>
          ))}
        </div>

        {allLinePrices.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
            No trend data for selected counts.
          </div>
        ) : (
          <>
            <svg
              width="100%"
              viewBox={`0 0 ${width} ${lineHeight}`}
              style={{ maxHeight: 260, cursor: 'pointer', display: 'block' }}
              onClick={(e) => {
                const targetDate = resolveNearestLineDate(resolveSvgX(e));
                if (targetDate) {
                  setPinnedLineDate((prev) => (prev === targetDate ? null : targetDate));
                }
              }}
              onMouseMove={(e) => {
                const targetDate = resolveNearestLineDate(resolveSvgX(e));
                if (targetDate) setHoveredLineDate(targetDate);
              }}
              onMouseLeave={() => setHoveredLineDate(null)}
            >
              <rect x={0} y={0} width={width} height={lineHeight} fill="transparent" />

              {[0, 0.5, 1].map((frac) => {
                const y = padTop + frac * linePlotH;
                const labelVal = Math.round(maxLineVal - frac * lineRange);
                return (
                  <g key={frac}>
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#cbe7f5" />
                    <text x={4} y={y + 4} fontSize="11" fill="#476682">
                      ₹{labelVal}
                    </text>
                  </g>
                );
              })}

              {activeLineIdx >= 0 && (
                <line
                  x1={getX(activeLineIdx, sampleDates.length)}
                  y1={padTop}
                  x2={getX(activeLineIdx, sampleDates.length)}
                  y2={padTop + linePlotH}
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
              )}

              {series.map((s, sIdx) => {
                if (s.points.length === 0) return null;
                const baseColor = LINE_COLORS[sIdx % LINE_COLORS.length];
                const singleSeriesMode = series.filter((x) => x.points.length > 0).length === 1;
                const mappedPoints = s.points.map((pt) => {
                  const dateIdx = sampleDates.indexOf(pt.date);
                  const xIdx = dateIdx >= 0 ? dateIdx : 0;
                  return { ...pt, cx: getX(xIdx, sampleDates.length), cy: getY(pt.price) };
                });
                const poly = mappedPoints.map((pt) => `${pt.cx},${pt.cy}`).join(' ');
                return (
                  <g key={s.count}>
                    {singleSeriesMode && mappedPoints.length > 1 ? (
                      mappedPoints.slice(1).map((pt, idx) => {
                        const prev = mappedPoints[idx];
                        const segColor =
                          pt.price > prev.price
                            ? UP_COLOR
                            : pt.price < prev.price
                              ? DOWN_COLOR
                              : FLAT_COLOR;
                        return (
                          <line
                            key={`${s.count}-seg-${pt.date}`}
                            x1={prev.cx}
                            y1={prev.cy}
                            x2={pt.cx}
                            y2={pt.cy}
                            stroke={segColor}
                            strokeWidth="2.8"
                          />
                        );
                      })
                    ) : (
                      <polyline fill="none" stroke={baseColor} strokeWidth="2.5" points={poly} />
                    )}
                    {mappedPoints.map((pt, idx) => {
                      const prev = idx > 0 ? mappedPoints[idx - 1].price : undefined;
                      const dotColor =
                        prev === undefined
                          ? baseColor
                          : pt.price > prev
                            ? UP_COLOR
                            : pt.price < prev
                              ? DOWN_COLOR
                              : baseColor;
                      const isActive = pt.date === activeLineDate;
                      if (!isActive && mappedPoints.length > 31) return null;
                      return (
                        <circle
                          key={`${s.count}-${pt.date}`}
                          cx={pt.cx}
                          cy={pt.cy}
                          r={isActive ? 6 : 3.4}
                          fill={dotColor}
                          stroke={isActive ? '#ffffff' : 'none'}
                          strokeWidth={isActive ? 2 : 0}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {sampleDates.length > 0 && (
                <>
                  <text x={padLeft} y={lineHeight - 6} fontSize="10.5" fontWeight="600" fill="#476682">
                    {formatDisplayDate(sampleDates[0])}
                  </text>
                  {sampleDates.length > 2 && (
                    <text
                      x={padLeft + plotW / 2}
                      y={lineHeight - 6}
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#476682"
                      textAnchor="middle"
                    >
                      {formatDisplayDate(sampleDates[Math.floor(sampleDates.length / 2)])}
                    </text>
                  )}
                  {sampleDates.length > 1 && (
                    <text
                      x={width - padRight}
                      y={lineHeight - 6}
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#476682"
                      textAnchor="end"
                    >
                      {formatDisplayDate(sampleDates[sampleDates.length - 1])}
                    </text>
                  )}
                </>
              )}

              {activeLineIdx >= 0 && activeLineEntries.length > 0 && activeLineDate && (
                (() => {
                  const pointX = getX(activeLineIdx, sampleDates.length);
                  const cols = activeLineEntries.length > 6 ? 2 : 1;
                  const rows = Math.ceil(activeLineEntries.length / cols);
                  const colW = 120;
                  const tipW = cols === 2 ? 252 : 138;
                  const tipH = 26 + rows * 20 + 6;
                  const tipX =
                    pointX + 12 + tipW <= width - 6
                      ? pointX + 12
                      : Math.max(padLeft, pointX - tipW - 12);
                  const tipY = 8;
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={tipX}
                        y={tipY}
                        width={tipW}
                        height={tipH}
                        rx={10}
                        fill="#ffffff"
                        stroke="#0284c7"
                        strokeWidth="1.6"
                      />
                      <text
                        x={tipX + 10}
                        y={tipY + 17}
                        fontSize="11.5"
                        fontWeight="700"
                        fill="#476682"
                      >
                        {formatDisplayDate(activeLineDate)}
                      </text>
                      {activeLineEntries.map((entry, i) => {
                        const colIdx = Math.floor(i / rows);
                        const rowIdx = i % rows;
                        return (
                          <text
                            key={entry.count}
                            x={tipX + 10 + colIdx * colW}
                            y={tipY + 37 + rowIdx * 20}
                            fontSize={cols === 2 ? '13' : '14.5'}
                            fontWeight="800"
                            fill={entry.color}
                          >
                            {formatCount(entry.count)}c: ₹{entry.price}
                          </text>
                        );
                      })}
                    </g>
                  );
                })()
              )}
            </svg>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              {series.map((s, idx) => {
                const firstPrice = s.points[0]?.price;
                const color = getTrendColor(s.latest, firstPrice);
                return (
                  <div
                    key={s.count}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600 }}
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
                      {formatCount(s.count)}c:{' '}
                      <strong style={{ color, fontSize: 16 }}>₹{s.latest}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                        (₹{s.min}–₹{s.max})
                      </span>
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
