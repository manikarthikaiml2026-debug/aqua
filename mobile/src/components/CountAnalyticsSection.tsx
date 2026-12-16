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
import { COLORS } from '../theme';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';

const UP_COLOR = '#15803D';
const DOWN_COLOR = '#DC2626';
const FLAT_COLOR = '#4A3423';
const LINE_COLORS = ['#4A3423', '#B88933', '#7A542E', '#9A6B1F', '#63412C', '#2F5233'];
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

  // Chart dimensions
  const width = 320;
  const barHeight = 205;
  const padLeft = 40;
  const padRight = 10;
  const padTop = 30;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.15 : 500;
  const slotW = plotW / Math.max(1, dateBars.length);
  const barW = Math.min(24, Math.max(6, slotW * 0.65));
  const barLabelStep = Math.max(1, Math.ceil(dateBars.length / 5));

  // Line Graph dimensions
  const lineHeight = 195;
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

  const handleRangePress = (key: AnalyticsRange) => {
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
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }
    setSelectedBarDate(null);
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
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
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
              />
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
              No price records on or before {analytics.meta.searchedDate}.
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
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.primaryDark }}>
                    {b.count}c: ₹{b.latestPrice}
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
            {t('barGraphTitle')} ({activeBarCount}c)
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {overallBarMeta ? (
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '800',
                  color: overallBarMeta.color,
                  backgroundColor:
                    overallBarMeta.diff > 0
                      ? '#DCFCE7'
                      : overallBarMeta.diff < 0
                        ? '#FEE2E2'
                        : COLORS.surface,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: 8,
                }}
              >
                {overallBarMeta.diff > 0 ? '▲ ' : overallBarMeta.diff < 0 ? '▼ ' : ''}
                {overallBarMeta.pctText}
              </Text>
            ) : null}
            {selectedBarPoint && selectedBarMeta ? (
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: selectedBarMeta.color }}>
                {formatDisplayDate(selectedBarPoint.date)}: ₹{selectedBarPoint.price} ({selectedBarMeta.pctText})
              </Text>
            ) : null}
          </View>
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
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{cnt}c</Text>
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
                  <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E3D5BA" />
                  <SvgText x={4} y={y + 4} fontSize="9" fill="#6E5D4F">
                    ₹{labelVal}
                  </SvgText>
                </React.Fragment>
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
                <React.Fragment key={pt.date}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={3}
                    fill={barColor}
                    stroke={isSelected ? '#2A1E16' : 'none'}
                    strokeWidth={isSelected ? 1.8 : 0}
                    onPress={() => setSelectedBarDate(pt.date)}
                  />
                  {dateBars.length <= 10 && (
                    <>
                      <SvgText
                        x={x + barW / 2}
                        y={Math.max(10, y - 13)}
                        fontSize="7.5"
                        fontWeight="bold"
                        fill={barColor}
                        textAnchor="middle"
                      >
                        ₹{pt.price}
                      </SvgText>
                      {idx > 0 && (
                        <SvgText
                          x={x + barW / 2}
                          y={Math.max(18, y - 3)}
                          fontSize="6.5"
                          fontWeight="bold"
                          fill={barColor}
                          textAnchor="middle"
                        >
                          {pctText}
                        </SvgText>
                      )}
                    </>
                  )}
                  {showTick && (
                    <SvgText
                      x={x + barW / 2}
                      y={barHeight - 8}
                      fontSize="7"
                      fontWeight="bold"
                      fill={isSelected ? barColor : '#4A3423'}
                      textAnchor="middle"
                    >
                      {dateLabel}
                    </SvgText>
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>

      {/* Below Bar Graph: Line Graph (Date-Wise Price Trend) */}
      <View style={styles.card}>
        <Text style={styles.subHeading}>
          {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
        </Text>

        <View style={styles.pillRow}>
          {availableCounts.map((cnt) => {
            const active = selectedCounts.includes(cnt);
            return (
              <TouchableOpacity
                key={cnt}
                onPress={() => onToggleCount(cnt)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{cnt}c</Text>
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
                    <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E3D5BA" />
                    <SvgText x={4} y={y + 4} fontSize="9" fill="#6E5D4F">
                      ₹{labelVal}
                    </SvgText>
                  </React.Fragment>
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
                  <React.Fragment key={s.count}>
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
                          <Line
                            key={`${s.count}-seg-${pt.date}`}
                            x1={getX(idx, s.points.length)}
                            y1={getY(prev.price)}
                            x2={getX(idx + 1, s.points.length)}
                            y2={getY(pt.price)}
                            stroke={segColor}
                            strokeWidth="2.5"
                          />
                        );
                      })
                    ) : (
                      <Polyline fill="none" stroke={baseColor} strokeWidth="2.2" points={poly} />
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
                          <Circle
                            key={`${s.count}-${pt.date}`}
                            cx={getX(idx, s.points.length)}
                            cy={getY(pt.price)}
                            r="2.8"
                            fill={dotColor}
                          />
                        );
                      })}
                  </React.Fragment>
                );
              })}

              {sampleDates.length > 0 && (
                <>
                  <SvgText x={padLeft} y={lineHeight - 6} fontSize="8.5" fill="#6E5D4F">
                    {formatDisplayDate(sampleDates[0])}
                  </SvgText>
                  <SvgText
                    x={padLeft + plotW / 2 - 20}
                    y={lineHeight - 6}
                    fontSize="8.5"
                    fill="#6E5D4F"
                  >
                    {sampleDates[Math.floor(sampleDates.length / 2)]
                      ? formatDisplayDate(sampleDates[Math.floor(sampleDates.length / 2)])
                      : ''}
                  </SvgText>
                  <SvgText x={width - padRight - 46} y={lineHeight - 6} fontSize="8.5" fill="#6E5D4F">
                    {formatDisplayDate(sampleDates[sampleDates.length - 1])}
                  </SvgText>
                </>
              )}
            </Svg>

            <View style={styles.legendWrap}>
              {series.map((s, idx) => {
                const firstPrice = s.points[0]?.price;
                const { diff, pctText, color } = getDeltaStats(s.latest, firstPrice);
                return (
                  <View key={s.count} style={styles.legendItem}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] },
                      ]}
                    />
                    <Text style={styles.legendText}>
                      {s.count}c:{' '}
                      <Text style={{ color, fontWeight: '800' }}>
                        ₹{s.latest} {diff > 0 ? '▲' : diff < 0 ? '▼' : ''} {pctText}
                      </Text>{' '}
                      (₹{s.min}–₹{s.max})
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  subHeading: { fontSize: 14.5, fontWeight: '700', color: COLORS.text },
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
  pillTextActive: { color: '#FAF7F0' },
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
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  legendText: { fontSize: 11.5, fontWeight: '600', color: COLORS.text },
});
