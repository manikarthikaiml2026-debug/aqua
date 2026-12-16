import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../theme';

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
  '#0F766E',
  '#EA580C',
  '#0284C7',
  '#7C3AED',
  '#DC2626',
  '#16A34A',
  '#D97706',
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
  const width = 320;
  const height = 185;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const prices = bars.map((b) => b.latestPrice).filter((p) => p > 0);
  const maxVal = prices.length ? Math.max(...prices) * 1.1 : 500;

  const count = Math.max(1, bars.length);
  const slotW = plotW / count;
  const barW = Math.min(26, slotW * 0.62);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Bar Graph · State-Wise Prices</Text>
        <Text style={styles.hint}>Tap bar to filter</Text>
      </View>

      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 0.5, 1].map((frac) => {
          const y = padTop + frac * plotH;
          const labelVal = Math.round(maxVal * (1 - frac));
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
              <SvgText x={2} y={y + 4} fontSize="9" fill="#64748B">
                ₹{labelVal}
              </SvgText>
            </React.Fragment>
          );
        })}

        {bars.map((bar, idx) => {
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const barH = maxVal > 0 ? Math.max(2, (bar.latestPrice / maxVal) * plotH) : 2;
          const y = padTop + plotH - barH;
          const isSelected = selectedRegion === 'ALL' || selectedRegion === bar.region;
          const fill =
            selectedRegion === bar.region
              ? COLORS.accent
              : isSelected
                ? COLORS.primary
                : '#94A3B8';

          return (
            <React.Fragment key={bar.region}>
              <Rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                fill={fill}
                onPress={() => onSelectRegion(selectedRegion === bar.region ? 'ALL' : bar.region)}
              />
              {bar.latestPrice > 0 && (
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
              )}
              <SvgText
                x={x + barW / 2}
                y={height - 10}
                fontSize="9.5"
                fontWeight="bold"
                fill={selectedRegion === bar.region ? COLORS.accent : '#334155'}
                textAnchor="middle"
              >
                {bar.region}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>

      <View style={styles.pillWrap}>
        {bars.map((b) => (
          <TouchableOpacity
            key={b.region}
            onPress={() => onSelectRegion(selectedRegion === b.region ? 'ALL' : b.region)}
            style={[
              styles.miniBadge,
              selectedRegion === b.region && { backgroundColor: COLORS.accent },
            ]}
          >
            <Text
              style={[
                styles.miniBadgeText,
                selectedRegion === b.region && { color: '#FFFFFF' },
              ]}
            >
              {b.region}: ₹{b.latestPrice} ({b.updateCount}d)
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export function StatePriceLineChart({
  series,
  rangeLabel,
}: {
  series: StateLineSeries[];
  rangeLabel: string;
}) {
  const width = 320;
  const height = 195;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allPrices = series.flatMap((s) => s.points.map((p) => p.price));
  const minVal = allPrices.length ? Math.min(...allPrices) - 10 : 100;
  const maxVal = allPrices.length ? Math.max(...allPrices) + 10 : 500;
  const range = Math.max(1, maxVal - minVal);

  const getX = (idx: number, total: number) => {
    const denom = Math.max(1, total - 1);
    return padLeft + (idx / denom) * plotW;
  };
  const getY = (price: number) => padTop + plotH - ((price - minVal) / range) * plotH;

  const sampleDates =
    series.find((s) => s.points.length > 0)?.points.map((p) => p.date) ?? [];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Line Graph · Update Trend ({rangeLabel})</Text>
      </View>

      {allPrices.length === 0 ? (
        <Text style={styles.empty}>No price updates found for this filter range.</Text>
      ) : (
        <>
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
                  <SvgText x={4} y={y + 4} fontSize="9.5" fill="#64748B">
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
                <React.Fragment key={s.region}>
                  <Polyline fill="none" stroke={color} strokeWidth="2.2" points={poly} />
                  {s.points.length <= 31 &&
                    s.points.map((pt, idx) => (
                      <Circle
                        key={`${s.region}-${pt.date}`}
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
                <SvgText x={padLeft} y={height - 6} fontSize="9" fill="#64748B">
                  {sampleDates[0].slice(2)}
                </SvgText>
                <SvgText
                  x={padLeft + plotW / 2 - 16}
                  y={height - 6}
                  fontSize="9"
                  fill="#64748B"
                >
                  {sampleDates[Math.floor(sampleDates.length / 2)]?.slice(2) || ''}
                </SvgText>
                <SvgText x={width - padRight - 36} y={height - 6} fontSize="9" fill="#64748B">
                  {sampleDates[sampleDates.length - 1].slice(2)}
                </SvgText>
              </>
            )}
          </Svg>

          <View style={styles.pillWrap}>
            {series.map((s, idx) => (
              <View key={s.region} style={styles.legendItem}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] },
                  ]}
                />
                <Text style={styles.legendText}>
                  {s.region}: ₹{s.latest} (₹{s.min}–₹{s.max})
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  hint: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  empty: {
    fontSize: 13,
    color: COLORS.textMuted,
    paddingVertical: 16,
    textAlign: 'center',
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  miniBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.text,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginRight: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.text,
  },
});
