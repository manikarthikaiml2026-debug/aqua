import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient } from '../api/client';
import { COLORS, CURRENCY_FONT, FONTS, formatINR, SHADOW, SHADOW_STRONG } from '../theme';
import { PriceAnalyticsPayload } from '../types';
import { formatDateDMY } from '../utils/dateFormat';
import { TransitionView } from './Motion';

export type TrendWindowKey = '10d' | '15d' | '1m' | '6m' | '1y';

const TREND_OPTIONS: Array<{ key: TrendWindowKey; days: number; labelKey: string }> = [
  { key: '10d', days: 10, labelKey: 'trend_10d' },
  { key: '15d', days: 15, labelKey: 'trend_15d' },
  { key: '1m', days: 30, labelKey: 'trend_1m' },
  { key: '6m', days: 180, labelKey: 'trend_6m' },
  { key: '1y', days: 365, labelKey: 'trend_1y' },
];

function toIsoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

interface PriceTrendCardProps {
  availableCounts: number[];
  formatCount: (count: number) => string;
  initialCount?: number;
  categoryId?: string;
  isAdmin?: boolean;
}

export function PriceTrendCard({
  availableCounts,
  formatCount,
  initialCount = 100,
  categoryId,
  isAdmin = false,
}: PriceTrendCardProps) {
  const { t } = useTranslation();
  const [windowKey, setWindowKey] = useState<TrendWindowKey>('10d');
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedCount, setSelectedCount] = useState<number>(initialCount);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [todayPayload, setTodayPayload] = useState<PriceAnalyticsPayload | null>(null);
  const [prevPayload, setPrevPayload] = useState<PriceAnalyticsPayload | null>(null);
  const cacheRef = useRef<Map<string, PriceAnalyticsPayload>>(new Map());

  useEffect(() => {
    if (availableCounts.length > 0 && !availableCounts.includes(selectedCount)) {
      setSelectedCount(availableCounts[0]);
    }
  }, [availableCounts.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeOpt = TREND_OPTIONS.find((o) => o.key === windowKey) ?? TREND_OPTIONS[0];
  const endpoint = isAdmin ? '/admin/analytics/price-updates' : '/prices/analytics';

  const fetchForDate = useCallback(
    async (isoDate: string): Promise<PriceAnalyticsPayload> => {
      const key = `${endpoint}:${categoryId || 'default'}:${isoDate}`;
      const hit = cacheRef.current.get(key);
      if (hit) return hit;
      const params = new URLSearchParams({ range: 'date', date: isoDate });
      if (categoryId) params.set('categoryId', categoryId);
      const res = await apiClient.get<{ data: PriceAnalyticsPayload }>(
        `${endpoint}?${params.toString()}`
      );
      cacheRef.current.set(key, res.data);
      return res.data;
    },
    [categoryId, endpoint]
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setErrorMsg('');
      try {
        const todayIso = toIsoDaysAgo(0);
        const prevIso = toIsoDaysAgo(activeOpt.days);
        const [tRes, pRes] = await Promise.all([
          fetchForDate(todayIso),
          fetchForDate(prevIso),
        ]);
        if (!cancelled) {
          setTodayPayload(tRes);
          setPrevPayload(pRes);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('Could not load price trend.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeOpt.days, fetchForDate]);

  const todayBar = todayPayload?.countBars.find((b) => b.count === selectedCount);
  const prevBar = prevPayload?.countBars.find((b) => b.count === selectedCount);

  const todayPrice = todayBar?.latestPrice ?? null;
  const prevPrice = prevBar?.latestPrice ?? null;
  const diff = todayPrice !== null && prevPrice !== null ? todayPrice - prevPrice : null;

  const isUp = diff !== null && diff > 0;
  const isDown = diff !== null && diff < 0;
  const trendColor = isUp ? COLORS.success : isDown ? COLORS.danger : COLORS.primary;
  const circleBg = isUp ? COLORS.successBg : isDown ? COLORS.dangerBg : COLORS.neutralBg;
  const circleBorder = isUp
    ? COLORS.successBorder
    : isDown
      ? COLORS.dangerBorder
      : COLORS.border;
  const arrowIcon = isUp ? 'arrow-up' : isDown ? 'arrow-down' : 'remove';

  const periodLabel = t(activeOpt.labelKey);

  return (
    <View style={styles.card}>
      {/* Deep Navy Header Band with Period Dropdown */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="trending-up" size={18} color={COLORS.goldSoft} />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {periodLabel} {t('priceTrendTitle')}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => setMenuOpen(true)}
          style={styles.dropdownBtn}
          accessibilityLabel="Select trend period"
        >
          <Text style={styles.dropdownBtnText}>{periodLabel}</Text>
          <Ionicons name="chevron-down" size={14} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {/* Horizontal Count Pills (single-select) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pillRow}>
            {availableCounts.map((cnt) => {
              const active = selectedCount === cnt;
              return (
                <TouchableOpacity
                  key={`trend-${cnt}`}
                  onPress={() => setSelectedCount(cnt)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {formatCount(cnt)} count
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Inner Comparison Box */}
        <View style={styles.compareBox}>
          {loading && !todayPayload ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color={COLORS.accent} />
            </View>
          ) : errorMsg ? (
            <Text style={styles.emptyText}>{errorMsg}</Text>
          ) : todayPrice === null && prevPrice === null ? (
            <Text style={styles.emptyText}>No price records found for this count.</Text>
          ) : (
            <TransitionView triggerKey={`${windowKey}-${selectedCount}-${todayPrice}-${prevPrice}`}>
              <View style={styles.mainRow}>
                {/* TODAY */}
                <View style={styles.priceCol}>
                  <Text style={[styles.colLabel, { color: '#B45309' }]}>{t('todayLabel')}</Text>
                  <Text style={[styles.priceValue, { color: '#047857' }]}>
                    {todayPrice !== null ? `${formatINR(todayPrice)}/kg` : '—'}
                  </Text>
                  {todayBar?.latestDate ? (
                    <Text style={styles.dateSub}>{formatDateDMY(todayBar.latestDate)}</Text>
                  ) : null}
                </View>

                {/* CENTER DIFF CIRCLE */}
                <View
                  style={[
                    styles.diffCircle,
                    { backgroundColor: circleBg, borderColor: circleBorder },
                  ]}
                >
                  <Ionicons name={arrowIcon} size={18} color={trendColor} />
                  <Text style={[styles.diffCircleText, { color: trendColor }]}>
                    {diff !== null ? formatINR(Math.abs(diff)) : '—'}
                  </Text>
                </View>

                {/* PREVIOUS */}
                <View style={styles.priceCol}>
                  <Text style={styles.colLabel}>{t('previousLabel')}</Text>
                  <Text style={[styles.priceValue, { color: COLORS.textSecondary }]}>
                    {prevPrice !== null ? `${formatINR(prevPrice)}/kg` : '—'}
                  </Text>
                  {prevBar?.latestDate ? (
                    <Text style={styles.dateSub}>{formatDateDMY(prevBar.latestDate)}</Text>
                  ) : null}
                </View>
              </View>

              {/* Summary Footer Line */}
              <View style={styles.summaryRow}>
                {diff === null ? (
                  <Text style={[styles.summaryText, { color: COLORS.textMuted }]}>
                    {t('trendNoPrevData', { period: periodLabel })}
                  </Text>
                ) : isUp ? (
                  <Text style={[styles.summaryText, { color: COLORS.success }]}>
                    ↑ {formatINR(diff)} {t('higherThan')} {periodLabel}
                  </Text>
                ) : isDown ? (
                  <Text style={[styles.summaryText, { color: COLORS.danger }]}>
                    ↓ {formatINR(Math.abs(diff))} {t('lowerThan')} {periodLabel}
                  </Text>
                ) : (
                  <Text style={[styles.summaryText, { color: COLORS.primary }]}>
                    — {t('sameAs')} {periodLabel}
                  </Text>
                )}
              </View>
            </TransitionView>
          )}
        </View>
      </View>

      {/* Period Dropdown Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)}>
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle}>{t('selectPeriod')}</Text>
            {TREND_OPTIONS.map((opt) => {
              const selected = opt.key === windowKey;
              return (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => {
                    setWindowKey(opt.key);
                    setMenuOpen(false);
                  }}
                  style={[styles.menuOption, selected && styles.menuOptionActive]}
                >
                  <Text style={[styles.menuOptionText, selected && styles.menuOptionTextActive]}>
                    {t(opt.labelKey)}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={18} color={COLORS.accent} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SHADOW,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.extraBold,
    flexShrink: 1,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  dropdownBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONTS.bold,
  },
  body: {
    padding: 14,
    gap: 12,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 7,
  },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pillText: {
    fontSize: 12.5,
    fontFamily: FONTS.bold,
    color: COLORS.primary,
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  compareBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.divider,
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  centerBox: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  colLabel: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  priceValue: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: CURRENCY_FONT,
  },
  dateSub: {
    fontSize: 10.5,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
  },
  diffCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  diffCircleText: {
    fontSize: 12.5,
    fontWeight: '800',
    fontFamily: CURRENCY_FONT,
  },
  summaryRow: {
    marginTop: 12,
    alignItems: 'center',
  },
  summaryText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 39, 68, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  menuSheet: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
    ...SHADOW_STRONG,
  },
  menuTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.extraBold,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  menuOptionActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.goldSoft,
  },
  menuOptionText: {
    fontSize: 14.5,
    fontFamily: FONTS.semiBold,
    color: COLORS.text,
  },
  menuOptionTextActive: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.extraBold,
  },
});
