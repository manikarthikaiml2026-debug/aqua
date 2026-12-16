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

const LINE_COLORS = ['#0F766E', '#EA580C', '#0284C7', '#7C3AED', '#DC2626', '#16A34A'];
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

  // Bar Graph dimensions
  const width = 320;
  const barHeight = 185;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 22;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;

  const barPrices = bars.map((b) => b.latestPrice).filter((p) => p > 0);
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.12 : 500;
  const slotW = plotW / Math.max(1, bars.length);
  const barW = Math.min(26, slotW * 0.62);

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
    onSelectRange('date', singleDate, singleDate);
  };

  const handleApplyCustom = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }
    onSelectRange('custom', startDate, endDate);
  };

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
            {t('pricesOnDate', { date: analytics.meta.searchedDate })}
          </Text>
          {analytics.meta.exactDateMatch === false && bars[0]?.latestDate ? (
            <Text style={{ fontSize: 12, color: COLORS.warning, fontWeight: '600' }}>
              {t('carriedForwardNote', { date: bars[0].latestDate })}
            </Text>
          ) : null}
          {bars.length === 0 ? (
            <Text style={styles.empty}>No price records on or before {analytics.meta.searchedDate}.</Text>
          ) : (
            <View style={styles.pillRow}>
              {bars.map((b) => (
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

      {/* First: Bar Graph (Count-wise Karnataka Prices) */}
      <View style={styles.card}>
        <Text style={styles.subHeading}>{t('barGraphTitle')}</Text>
        {bars.length === 0 ? (
          <Text style={styles.empty}>No price records in this period.</Text>
        ) : (
          <Svg width="100%" height={barHeight} viewBox={`0 0 ${width} ${barHeight}`}>
            {[0, 0.5, 1].map((frac) => {
              const y = padTop + frac * barPlotH;
              const labelVal = Math.round(maxBarVal * (1 - frac));
              return (
                <React.Fragment key={frac}>
                  <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" />
                  <SvgText x={2} y={y + 4} fontSize="9" fill="#64748B">
                    ₹{labelVal}
                  </SvgText>
                </React.Fragment>
              );
            })}

            {bars.map((bar, idx) => {
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const h = maxBarVal > 0 ? Math.max(2, (bar.latestPrice / maxBarVal) * barPlotH) : 2;
              const y = padTop + barPlotH - h;
              const selected = selectedCounts.includes(bar.count);
              return (
                <React.Fragment key={bar.count}>
                  <Rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={selected ? COLORS.accent : COLORS.primary}
                    onPress={() => onToggleCount(bar.count)}
                  />
                  <SvgText
                    x={x + barW / 2}
                    y={Math.max(11, y - 4)}
                    fontSize="8.5"
                    fontWeight="bold"
                    fill="#0F172A"
                    textAnchor="middle"
                  >
                    ₹{bar.latestPrice}
                  </SvgText>
                  <SvgText
                    x={x + barW / 2}
                    y={barHeight - 8}
                    fontSize="9.5"
                    fontWeight="bold"
                    fill={selected ? COLORS.accent : '#334155'}
                    textAnchor="middle"
                  >
                    {bar.count}c
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>

      {/* Below Bar Graph: Line Graph (Price Trend) */}
      <View style={styles.card}>
        <Text style={styles.subHeading}>
          {t('lineGraphTitle')} {windowLabel ? `(${windowLabel})` : ''}
        </Text>

        <View style={styles.pillRow}>
          {(bars.length > 0 ? bars.map((b) => b.count) : [100, 90, 80]).map((cnt) => {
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
                    <Line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#E2E8F0" />
                    <SvgText x={2} y={y + 4} fontSize="9" fill="#64748B">
                      ₹{labelVal}
                    </SvgText>
                  </React.Fragment>
                );
              })}

              {series.map((s, sIdx) => {
                if (s.points.length === 0) return null;
                const color = LINE_COLORS[sIdx % LINE_COLORS.length];
                const poly = s.points
                  .map((pt, idx) => `${getX(idx, s.points.length)},${getY(pt.price)}`)
                  .join(' ');
                return (
                  <React.Fragment key={s.count}>
                    <Polyline fill="none" stroke={color} strokeWidth="2.2" points={poly} />
                    {s.points.length <= 31 &&
                      s.points.map((pt, idx) => (
                        <Circle
                          key={`${s.count}-${pt.date}`}
                          cx={getX(idx, s.points.length)}
                          cy={getY(pt.price)}
                          r="2.5"
                          fill={color}
                        />
                      ))}
                  </React.Fragment>
                );
              })}

              {sampleDates.length > 0 && (
                <>
                  <SvgText x={padLeft} y={lineHeight - 6} fontSize="9" fill="#64748B">
                    {sampleDates[0].slice(2)}
                  </SvgText>
                  <SvgText
                    x={padLeft + plotW / 2 - 16}
                    y={lineHeight - 6}
                    fontSize="9"
                    fill="#64748B"
                  >
                    {sampleDates[Math.floor(sampleDates.length / 2)]?.slice(2) || ''}
                  </SvgText>
                  <SvgText x={width - padRight - 38} y={lineHeight - 6} fontSize="9" fill="#64748B">
                    {sampleDates[sampleDates.length - 1].slice(2)}
                  </SvgText>
                </>
              )}
            </Svg>

            <View style={styles.legendWrap}>
              {series.map((s, idx) => (
                <View key={s.count} style={styles.legendItem}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] },
                    ]}
                  />
                  <Text style={styles.legendText}>
                    {s.count}c: ₹{s.latest} (₹{s.min}–₹{s.max})
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#F1F5F9',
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
    backgroundColor: '#F8FAFC',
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
