import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../theme';
import { TrendSeries } from '../types';

interface TrendChartProps {
  series: TrendSeries[];
  selectedCounts: number[];
  availableCounts: number[];
  onToggleCount: (count: number) => void;
}

const SERIES_COLORS = ['#0F766E', '#EA580C', '#0284C7', '#7C3AED', '#DC2626'];

export function TrendChart({
  series,
  selectedCounts,
  availableCounts,
  onToggleCount,
}: TrendChartProps) {
  const width = 320;
  const height = 190;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;

  const allPrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minVal = allPrices.length ? Math.min(...allPrices) - 10 : 100;
  const maxVal = allPrices.length ? Math.max(...allPrices) + 10 : 500;
  const range = Math.max(1, maxVal - minVal);

  const maxPoints = Math.max(2, ...series.map((s) => s.points.length));
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number, total: number) => {
    const denom = Math.max(1, total - 1);
    return padLeft + (idx / denom) * plotW;
  };
  const getY = (price: number) => padTop + plotH - ((price - minVal) / range) * plotH;

  const sampleDates = series.find((s) => s.points.length > 0)?.points.map((p) => p.date.slice(5)) ?? [];

  return (
    <View style={styles.card}>
      <View style={styles.chipRow}>
        {availableCounts.map((c) => {
          const active = selectedCounts.includes(c);
          return (
            <TouchableOpacity
              key={c}
              onPress={() => onToggleCount(c)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}c</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + frac * plotH;
          const labelVal = Math.round(maxVal - frac * range);
          return (
            <React.Fragment key={frac}>
              <Line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <SvgText x={4} y={y + 4} fontSize="10" fill="#64748B">
                ₹{labelVal}
              </SvgText>
            </React.Fragment>
          );
        })}

        {series.map((s, sIdx) => {
          if (s.points.length === 0) return null;
          const color = SERIES_COLORS[sIdx % SERIES_COLORS.length];
          const polyPoints = s.points
            .map((pt, idx) => `${getX(idx, s.points.length)},${getY(pt.price)}`)
            .join(' ');
          return (
            <React.Fragment key={s.count}>
              <Polyline fill="none" stroke={color} strokeWidth="2.5" points={polyPoints} />
              {s.points.map((pt, idx) => (
                <Circle
                  key={`${s.count}-${pt.date}`}
                  cx={getX(idx, s.points.length)}
                  cy={getY(pt.price)}
                  r="3"
                  fill={color}
                />
              ))}
            </React.Fragment>
          );
        })}

        {sampleDates.length > 0 && (
          <>
            <SvgText x={padLeft} y={height - 6} fontSize="9" fill="#64748B">
              {sampleDates[0]}
            </SvgText>
            <SvgText
              x={getX(Math.floor((maxPoints - 1) / 2), maxPoints) - 12}
              y={height - 6}
              fontSize="9"
              fill="#64748B"
            >
              {sampleDates[Math.floor(sampleDates.length / 2)] || ''}
            </SvgText>
            <SvgText x={width - padRight - 28} y={height - 6} fontSize="9" fill="#64748B">
              {sampleDates[sampleDates.length - 1]}
            </SvgText>
          </>
        )}
      </Svg>

      <View style={styles.legendRow}>
        {series.map((s, idx) => (
          <View key={s.count} style={styles.legendItem}>
            <View
              style={[
                styles.dot,
                { backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] },
              ]}
            />
            <Text style={styles.legendText}>
              {s.count}c: ₹{s.latest} (₹{s.min}–₹{s.max})
            </Text>
          </View>
        ))}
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
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  legendRow: {
    marginTop: 8,
    gap: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
  },
});
