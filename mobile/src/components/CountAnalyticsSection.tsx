import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, CURRENCY_FONT, formatINR } from '../theme';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const UP_COLOR = '#15803D';
const DOWN_COLOR = '#DC2626';
const FLAT_COLOR = '#0D3B66';
const LINE_COLORS = ['#0D3B66', '#0284C7', '#06B6D4', '#0F766E', '#1D4ED8', '#0369A1'];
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
  const [selectedLineDate, setSelectedLineDate] = useState<string | null>(null);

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

  const width = 320;
  const barHeight = 224;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 36;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.15 : 500;
  const slotW = plotW / Math.max(1, dateBars.length);
  const barW = Math.min(24, Math.max(6, slotW * 0.65));
  const barLabelStep = Math.max(1, Math.ceil(dateBars.length / 5));

  const lineHeight = 210;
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

  const handleRangePress = (key: AnalyticsRange) => {
    setSelectedBarDate(null);
    setSelectedLineDate(null);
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
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }
    setSelectedBarDate(null);
    setSelectedLineDate(null);
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }
    setSelectedBarDate(null);
    setSelectedLineDate(null);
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

  const activeLineIdx = selectedLineDate ? sampleDates.indexOf(selectedLineDate) : -1;
  const activeLineEntries =
    selectedLineDate && activeLineIdx >= 0
      ? series
          .map((s, sIdx) => {
            const pt = s.points.find((p) => p.date === selectedLineDate);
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
    <View style={{ gap: 12 }}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.heading}>{t('priceAnalytics')}</Text>
          {loading ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pillRow}>
            {RANGE_KEYS.map((key) => {
              const active =
                (activeRange === key && !showCustomInputs && !showDateInput) ||
                (key === 'custom' && showCustomInputs) ||
                (key === 'date' && showDateInput);
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => handleRangePress(key)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {t(`range_${key}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {showDateInput && (
          <View style={styles.customRow}>
            <TextInput
              style={[styles.input, { flex: 1.5 }]}
              value={singleDate}
              onChangeText={setSingleDate}
              placeholder="YYYY-MM-DD"
            />
            <TouchableOpacity
              style={[styles.applyBtn, { flex: 1, justifyContent: 'center' }]}
              onPress={handleSearchSingleDate}
            >
              <Text style={styles.applyBtnText}>{t('searchDateBtn')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {showCustomInputs && (
          <View style={{ gap: 8, marginTop: 4 }}>
            <View style={styles.customRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.dateLabel}>{t('fromDate')}</Text>
                <TextInput
                  style={styles.input}
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="YYYY-MM-DD"
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.dateLabel}>{t('toDate')}</Text>
                <TextInput
                  style={styles.input}
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="YYYY-MM-DD"
                />
              </View>
            </View>
            <TouchableOpacity style={styles.applyBtn} onPress={handleApplyCustom}>
              <Text style={styles.applyBtnText}>{t('applyRange')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Searched Particular Date Price Summary */}
      {analytics?.meta?.range === 'date' && analytics.meta.searchedDate && (
        <View style={styles.card}>
          <Text style={styles.subHeading}>
            {t('pricesOnDate', { date: formatDisplayDate(analytics.meta.searchedDate) })}
          </Text>
          {analytics.meta.exactDateMatch === false && countBars[0]?.latestDate ? (
            <Text style={{ fontSize: 12, color: COLORS.warning, fontWeight: '600' }}>
              {t('carriedForwardNote', { date: formatDisplayDate(countBars[0].latestDate) })}
            </Text>
          ) : null}
          {countBars.length === 0 ? (
            <Text style={styles.empty}>
              No price records on or before {formatDisplayDate(analytics.meta.searchedDate)}.
            </Text>
          ) : (
            <View style={styles.pillRow}>
              {countBars.map((b) => (
                <View
                  key={b.count}
                  style={{
                    backgroundColor: COLORS.primaryLight,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '700',
                      fontFamily: CURRENCY_FONT,
                      color: COLORS.primaryDark,
                    }}
                  >
                    {formatCount(b.count)}c: {formatINR(b.latestPrice)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* First: Bar Graph (Date-Wise Prices for Selected Count) */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.subHeading}>
            {t('barGraphTitle')} ({formatCount(activeBarCount)}c)
          </Text>
          {selectedBarPoint ? (
            <Text
              style={{
                fontSize: 14,
                fontWeight: '700',
                fontFamily: CURRENCY_FONT,
                color: selectedBarColor,
                backgroundColor: COLORS.primaryLight,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 8,
              }}
            >
              {formatDisplayDate(selectedBarPoint.date)}: {formatINR(selectedBarPoint.price)}
            </Text>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pillRow}>
            {availableCounts.map((cnt) => {
              const active = activeBarCount === cnt;
              return (
                <TouchableOpacity
                  key={cnt}
                  onPress={() => handlePickBarCount(cnt)}
                  style={[
                    styles.pill,
                    active && { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
                  ]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {formatCount(cnt)}c
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {dateBars.length === 0 ? (
          <Text style={styles.empty}>No date-wise price records in this period.</Text>
        ) : (
          <Svg width="100%" height={barHeight} viewBox={`0 0 ${width} ${barHeight}`}>
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
              return (
                <React.Fragment key={frac}>
                  <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#CBE7F5" />
                  <SvgText x={2} y={y + 4} fontSize="8.5" fontFamily={CURRENCY_FONT} fill="#476682">
                    {formatINR(labelVal)}
                  </SvgText>
                </React.Fragment>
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
                <React.Fragment key={pt.date}>
                  <Rect
                    x={slotX}
                    y={0}
                    width={slotW}
                    height={barHeight}
                    fill="transparent"
                    onPress={() => setSelectedBarDate(pt.date)}
                  />
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={3}
                    fill={barColor}
                    stroke={isSelected ? '#082744' : 'none'}
                    strokeWidth={isSelected ? 1.8 : 0}
                    onPress={() => setSelectedBarDate(pt.date)}
                  />
                  {dateBars.length <= 12 && (
                    <SvgText
                      x={x + barW / 2}
                      y={Math.max(15, y - 6)}
                      fontSize={dateBars.length <= 8 ? '9.5' : '8'}
                      fontWeight="700"
                      fontFamily={CURRENCY_FONT}
                      fill={barColor}
                      textAnchor="middle"
                    >
                      {formatINR(pt.price)}
                    </SvgText>
                  )}
                  {showTick && (
                    <SvgText
                      x={x + barW / 2}
                      y={barHeight - 8}
                      fontSize="8"
                      fontWeight="bold"
                      fill={isSelected ? barColor : '#476682'}
                      textAnchor="middle"
                    >
                      {dateLabel}
                    </SvgText>
                  )}
                </React.Fragment>
              );
            })}

            {selectedBarPoint && selectedBarIdx >= 0 && selectedBarDate ? (
              (() => {
                const centerX = padLeft + selectedBarIdx * slotW + slotW / 2;
                const tipW = 108;
                const tipH = 22;
                const tipX = Math.max(padLeft, Math.min(width - padRight - tipW, centerX - tipW / 2));
                const tipY = 3;
                return (
                  <>
                    <Rect
                      x={tipX}
                      y={tipY}
                      width={tipW}
                      height={tipH}
                      rx={7}
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth="1.4"
                    />
                    <SvgText
                      x={tipX + tipW / 2}
                      y={tipY + 14.5}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily={CURRENCY_FONT}
                      fill="#082744"
                      textAnchor="middle"
                    >
                      {formatDisplayDate(selectedBarPoint.date)} · {formatINR(selectedBarPoint.price)}
                    </SvgText>
                  </>
                );
              })()
            ) : null}
          </Svg>
        )}
      </View>

      {/* Below Bar Graph: Line Graph (Date-Wise Price Trend) */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.subHeading, { flexShrink: 1 }]}>
            {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
          </Text>
          {selectedLineDate && activeLineEntries.length > 0 ? (
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                fontFamily: CURRENCY_FONT,
                color: COLORS.primaryDark,
                backgroundColor: COLORS.primaryLight,
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 8,
                flexShrink: 1,
              }}
            >
              {formatDisplayDate(selectedLineDate)}:{' '}
              {activeLineEntries.map((e) => `${formatCount(e.count)}c ${formatINR(e.price)}`).join(' · ')}
            </Text>
          ) : null}
        </View>

        <View style={styles.pillRow}>
          {availableCounts.map((cnt) => {
            const active = selectedCounts.includes(cnt);
            return (
              <TouchableOpacity
                key={cnt}
                onPress={() => onToggleCount(cnt)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {formatCount(cnt)}c
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {allLinePrices.length === 0 ? (
          <Text style={styles.empty}>No trend data for selected counts.</Text>
        ) : (
          <>
            <Svg width="100%" height={lineHeight} viewBox={`0 0 ${width} ${lineHeight}`}>
              {[0, 0.5, 1].map((frac) => {
                const y = padTop + frac * linePlotH;
                const labelVal = Math.round(maxLineVal - frac * lineRange);
                return (
                  <React.Fragment key={frac}>
                    <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#CBE7F5" />
                    <SvgText x={2} y={y + 4} fontSize="8.5" fontFamily={CURRENCY_FONT} fill="#476682">
                      {formatINR(labelVal)}
                    </SvgText>
                  </React.Fragment>
                );
              })}

              {activeLineIdx >= 0 && (
                <Line
                  x1={getX(activeLineIdx, sampleDates.length)}
                  y1={padTop}
                  x2={getX(activeLineIdx, sampleDates.length)}
                  y2={padTop + linePlotH}
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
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
                  <React.Fragment key={s.count}>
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
                          <Line
                            key={`${s.count}-seg-${pt.date}`}
                            x1={prev.cx}
                            y1={prev.cy}
                            x2={pt.cx}
                            y2={pt.cy}
                            stroke={segColor}
                            strokeWidth="2.5"
                          />
                        );
                      })
                    ) : (
                      <Polyline fill="none" stroke={baseColor} strokeWidth="2.3" points={poly} />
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
                      const isActive = pt.date === selectedLineDate;
                      if (!isActive && mappedPoints.length > 31) return null;
                      return (
                        <Circle
                          key={`${s.count}-${pt.date}`}
                          cx={pt.cx}
                          cy={pt.cy}
                          r={isActive ? 5 : 2.9}
                          fill={dotColor}
                          stroke={isActive ? '#FFFFFF' : 'none'}
                          strokeWidth={isActive ? 1.5 : 0}
                        />
                      );
                    })}
                  </React.Fragment>
                );
              })}

              {sampleDates.length > 0 && (
                <>
                  <SvgText x={padLeft} y={lineHeight - 6} fontSize="8.5" fill="#476682">
                    {formatDisplayDate(sampleDates[0])}
                  </SvgText>
                  {sampleDates.length > 2 && (
                    <SvgText
                      x={padLeft + plotW / 2}
                      y={lineHeight - 6}
                      fontSize="8.5"
                      fill="#476682"
                      textAnchor="middle"
                    >
                      {formatDisplayDate(sampleDates[Math.floor(sampleDates.length / 2)])}
                    </SvgText>
                  )}
                  {sampleDates.length > 1 && (
                    <SvgText
                      x={width - padRight}
                      y={lineHeight - 6}
                      fontSize="8.5"
                      fill="#476682"
                      textAnchor="end"
                    >
                      {formatDisplayDate(sampleDates[sampleDates.length - 1])}
                    </SvgText>
                  )}
                </>
              )}

              {/* Full-width touch columns across the entire line graph */}
              {sampleDates.map((d, idx) => {
                const slotWidth = width / Math.max(1, sampleDates.length);
                const xStart =
                  sampleDates.length <= 1
                    ? 0
                    : idx === 0
                      ? 0
                      : (getX(idx - 1, sampleDates.length) + getX(idx, sampleDates.length)) / 2;
                const xEnd =
                  sampleDates.length <= 1
                    ? width
                    : idx === sampleDates.length - 1
                      ? width
                      : (getX(idx, sampleDates.length) + getX(idx + 1, sampleDates.length)) / 2;
                const colWidth = Math.max(slotWidth * 0.5, xEnd - xStart);
                return (
                  <Rect
                    key={`hit-${d}`}
                    x={xStart}
                    y={0}
                    width={colWidth}
                    height={lineHeight}
                    fill="transparent"
                    onPress={() => setSelectedLineDate((prev) => (prev === d ? null : d))}
                  />
                );
              })}

              {activeLineIdx >= 0 && activeLineEntries.length > 0 && selectedLineDate && (
                (() => {
                  const pointX = getX(activeLineIdx, sampleDates.length);
                  const tipW = 124;
                  const tipH = 22 + activeLineEntries.length * 16;
                  const tipX =
                    pointX + 8 + tipW <= width - 4
                      ? pointX + 8
                      : Math.max(padLeft, pointX - tipW - 8);
                  const tipY = 6;
                  return (
                    <>
                      <Rect
                        x={tipX}
                        y={tipY}
                        width={tipW}
                        height={tipH}
                        rx={8}
                        fill="#FFFFFF"
                        stroke="#0284C7"
                        strokeWidth="1.4"
                      />
                      <SvgText
                        x={tipX + 8}
                        y={tipY + 13}
                        fontSize="9"
                        fontWeight="bold"
                        fill="#476682"
                      >
                        {formatDisplayDate(selectedLineDate)}
                      </SvgText>
                      {activeLineEntries.map((entry, i) => (
                        <SvgText
                          key={entry.count}
                          x={tipX + 8}
                          y={tipY + 29 + i * 15}
                          fontSize="11"
                          fontWeight="700"
                          fontFamily={CURRENCY_FONT}
                          fill={entry.color}
                        >
                          {formatCount(entry.count)}c: {formatINR(entry.price)}
                        </SvgText>
                      ))}
                    </>
                  );
                })()
              )}
            </Svg>

            <View style={styles.legendWrap}>
              {series.map((s, idx) => {
                const firstPrice = s.points[0]?.price;
                const color = getTrendColor(s.latest, firstPrice);
                return (
                  <View key={s.count} style={styles.legendItem}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] },
                      ]}
                    />
                    <Text style={[styles.legendText, { fontFamily: CURRENCY_FONT }]}>
                      {formatCount(s.count)}c:{' '}
                      <Text style={{ color, fontWeight: '700', fontSize: 14, fontFamily: CURRENCY_FONT }}>
                        {formatINR(s.latest)}
                      </Text>{' '}
                      ({formatINR(s.min)}–{formatINR(s.max)})
                    </Text>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  heading: { fontSize: 16, fontWeight: '700', color: COLORS.text, flexShrink: 1 },
  subHeading: { fontSize: 14.5, fontWeight: '700', color: COLORS.text, flexShrink: 1 },
  dateLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.textMuted },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pillText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  pillTextActive: { color: '#FFFFFF' },
  customRow: { flexDirection: 'row', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    backgroundColor: COLORS.surface,
  },
  applyBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  applyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  empty: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 14 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1, maxWidth: '100%' },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  legendText: { fontSize: 12, fontWeight: '600', color: COLORS.text, flexShrink: 1 },
});
