import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Image,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { apiClient } from '../api/client';
import { COLORS, CURRENCY_FONT, FONTS, formatINR, SHADOW, SHADOW_STRONG } from '../theme';
import { AnalyticsRange, PriceAnalyticsPayload } from '../types';
import {
  daysAgoDMY,
  formatChartDateDM,
  formatDateDMY,
  parseDMYToIso,
  todayDMY,
} from '../utils/dateFormat';
import { FadeInView, TransitionView } from './Motion';
import { PriceTrendCard } from './PriceTrendCard';

const UP_COLOR = '#16A34A';
const DOWN_COLOR = '#DC2626';
const FLAT_COLOR = '#0D3B66';
const COMPARE_A_COLOR = '#0D3B66';
const COMPARE_B_COLOR = '#0284C7';
const PERIOD_OPTIONS: Array<'7d' | '1m' | '1y'> = ['7d', '1m', '1y'];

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
  selectedCount: number;
  categoryId?: string;
  isAdmin?: boolean;
  loading?: boolean;
  onSelectRange: (range: AnalyticsRange, customStart?: string, customEnd?: string) => void;
  onSelectCount: (count: number) => void;
}

export function CountAnalyticsSection({
  analytics,
  activeRange,
  selectedCount,
  categoryId,
  isAdmin = false,
  loading,
  onSelectRange,
  onSelectCount,
}: CountAnalyticsSectionProps) {
  const { t } = useTranslation();

  // Filter bar state
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [showCustomInputs, setShowCustomInputs] = useState(activeRange === 'custom');
  const [showDateInput, setShowDateInput] = useState(activeRange === 'date');
  const [singleDate, setSingleDate] = useState(todayDMY());
  const [startDate, setStartDate] = useState(daysAgoDMY(29));
  const [endDate, setEndDate] = useState(todayDMY());

  // Chart interaction state
  const [chartContainerW, setChartContainerW] = useState(320);
  const [selectedBarDate, setSelectedBarDate] = useState<string | null>(null);
  const [selectedLineDate, setSelectedLineDate] = useState<string | null>(null);

  // Compare mode state
  const [compareMode, setCompareMode] = useState<'date' | 'count'>('date');
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [compareDateA, setCompareDateA] = useState(daysAgoDMY(7));
  const [compareDateB, setCompareDateB] = useState(todayDMY());
  const [compareDateRes, setCompareDateRes] = useState<{
    a: PriceAnalyticsPayload;
    b: PriceAnalyticsPayload;
  } | null>(null);
  const [compareCountA, setCompareCountA] = useState<number>(100);
  const [compareCountB, setCompareCountB] = useState<number>(80);
  const [compareCountRes, setCompareCountRes] = useState<PriceAnalyticsPayload | null>(null);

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

  // Keep compare counts valid whenever availableCounts loads
  useEffect(() => {
    if (availableCounts.length > 0 && !availableCounts.includes(compareCountA)) {
      setCompareCountA(availableCounts[0]);
    }
    if (availableCounts.length > 1 && !availableCounts.includes(compareCountB)) {
      setCompareCountB(availableCounts[1]);
    }
  }, [availableCounts.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Single selected series for BOTH Bar and Line graphs
  const activeSeries =
    series.find((s) => s.count === selectedCount && s.points.length > 0) ||
    series.find((s) => s.points.length > 0) ||
    null;
  const activeDisplayCount = activeSeries?.count ?? selectedCount;

  const dateBars = [...(activeSeries?.points ?? [])].reverse();
  const linePointsAsc = activeSeries?.points ?? [];
  const linePrices = linePointsAsc.map((p) => p.price).filter((p) => p > 0);
  const latestPrice = linePrices.length ? linePrices[linePrices.length - 1] : 0;
  const firstPrice = linePrices.length ? linePrices[0] : 0;
  const minPrice = linePrices.length ? Math.min(...linePrices) : 0;
  const maxPrice = linePrices.length ? Math.max(...linePrices) : 0;
  const periodDelta = linePrices.length > 1 ? latestPrice - firstPrice : 0;
  const periodDeltaColor =
    periodDelta > 0 ? UP_COLOR : periodDelta < 0 ? DOWN_COLOR : FLAT_COLOR;
  const periodDeltaBg =
    periodDelta > 0
      ? COLORS.successBg
      : periodDelta < 0
        ? COLORS.dangerBg
        : COLORS.neutralBg;
  const lineTrendColor =
    periodDelta > 0 ? UP_COLOR : periodDelta < 0 ? DOWN_COLOR : COLORS.accent;
  const deltaBadgeLabel =
    periodDelta > 0
      ? `▲ +${formatINR(periodDelta)}`
      : periodDelta < 0
        ? `▼ -${formatINR(Math.abs(periodDelta))}`
        : `— ${formatINR(0)}`;

  const windowLabel = analytics?.meta
    ? `${formatChartDateDM(analytics.meta.startDate)} – ${formatChartDateDM(analytics.meta.endDate)}`
    : '';

  const activePeriodKey: '7d' | '1m' | '1y' =
    activeRange === '7d' ? '7d' : activeRange === '1y' ? '1y' : '1m';
  const periodActive =
    !showCustomInputs &&
    !showDateInput &&
    !compareOpen &&
    (activeRange === '7d' || activeRange === '1m' || activeRange === '1y');

  const handleChartLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w >= 220 && Math.abs(w - chartContainerW) > 2) {
      setChartContainerW(w);
    }
  };

  // SVG dimensions — stock-market style right-side Y-axis, clean generous padding
  const width = Math.max(280, chartContainerW - 32);
  const barHeight = 216;
  const lineHeight = 212;
  const padLeft = 10;
  const padRight = 54;
  const padTop = 30;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const barPlotH = barHeight - padTop - padBottom;
  const linePlotH = lineHeight - padTop - padBottom;

  const barPrices = dateBars.map((p) => p.price).filter((p) => p > 0);
  const minBarBase = barPrices.length ? Math.max(0, Math.min(...barPrices) * 0.85) : 0;
  const maxBarVal = barPrices.length ? Math.max(...barPrices) * 1.06 : 500;
  const barRange = Math.max(1, maxBarVal - minBarBase);
  // Always fit exactly 8 bins cleanly in the visible viewport;
  // beyond 8 bins, keep identical slotW & barW and scroll horizontally.
  const STANDARD_BINS = 8;
  const yAxisW = 44;
  const visibleBarW = Math.max(220, chartContainerW - 26 - yAxisW);
  const barInnerPad = 4;
  const slotW = (visibleBarW - barInnerPad) / STANDARD_BINS;
  const barW = Math.max(12, Math.min(26, slotW * 0.62));
  const barSvgW =
    dateBars.length <= STANDARD_BINS
      ? visibleBarW
      : Math.ceil(dateBars.length * slotW + barInnerPad);

  const priceSpread = linePrices.length ? Math.max(10, (maxPrice - minPrice) * 0.18) : 20;
  const minLineVal = linePrices.length ? Math.max(0, minPrice - priceSpread) : 100;
  const maxLineVal = linePrices.length ? maxPrice + priceSpread : 500;
  const lineRange = Math.max(1, maxLineVal - minLineVal);

  const sampleDates = linePointsAsc.map((p) => p.date);
  const getX = (idx: number, total: number) =>
    total <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (total - 1)) * plotW;
  const getY = (price: number) =>
    padTop + linePlotH - ((price - minLineVal) / lineRange) * linePlotH;

  // Google Finance-style touch, hold & drag scrubbing for the Line Graph
  const lineScrubRef = useRef({ dates: sampleDates, padLeft, plotW });
  lineScrubRef.current = { dates: sampleDates, padLeft, plotW };

  const updateLineFromX = (rawX: number) => {
    const { dates, padLeft: pL, plotW: pW } = lineScrubRef.current;
    if (!dates.length) return;
    if (dates.length === 1) {
      setSelectedLineDate(dates[0]);
      return;
    }
    const clamped = Math.max(0, Math.min(pW, rawX - pL));
    const idx = Math.round((clamped / pW) * (dates.length - 1));
    const picked = dates[Math.max(0, Math.min(dates.length - 1, idx))];
    setSelectedLineDate((prev) => (prev === picked ? prev : picked));
  };

  const linePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        updateLineFromX(evt.nativeEvent.locationX);
      },
      onPanResponderMove: (evt) => {
        updateLineFromX(evt.nativeEvent.locationX);
      },
      onPanResponderRelease: () => {
        // Keep the last scrubbed point visible until user taps another or leaves
      },
    })
  ).current;

  const analyticsEndpoint = isAdmin ? '/admin/analytics/price-updates' : '/prices/analytics';

  const runDateCompare = async () => {
    const isoA = parseDMYToIso(compareDateA);
    const isoB = parseDMYToIso(compareDateB);
    if (!isoA || !isoB) {
      setCompareError('Use DD-MM-YYYY format for both dates (e.g. 23-12-2026).');
      return;
    }
    setCompareError('');
    setCompareBusy(true);
    try {
      const mkParams = (d: string) => {
        const p = new URLSearchParams({ range: 'date', date: d, counts: String(selectedCount) });
        if (categoryId) p.set('categoryId', categoryId);
        return p.toString();
      };
      const [resA, resB] = await Promise.all([
        apiClient.get<{ data: PriceAnalyticsPayload }>(`${analyticsEndpoint}?${mkParams(isoA)}`),
        apiClient.get<{ data: PriceAnalyticsPayload }>(`${analyticsEndpoint}?${mkParams(isoB)}`),
      ]);
      setCompareDateRes({ a: resA.data, b: resB.data });
    } catch {
      setCompareError('Could not load comparison for those dates.');
    } finally {
      setCompareBusy(false);
    }
  };

  const runCountCompare = async (cA = compareCountA, cB = compareCountB) => {
    setCompareError('');
    setCompareBusy(true);
    try {
      const p = new URLSearchParams({
        range: activePeriodKey,
        counts: Array.from(new Set([cA, cB])).join(','),
      });
      if (categoryId) p.set('categoryId', categoryId);
      const res = await apiClient.get<{ data: PriceAnalyticsPayload }>(
        `${analyticsEndpoint}?${p.toString()}`
      );
      setCompareCountRes(res.data);
    } catch {
      setCompareError('Could not load count comparison.');
    } finally {
      setCompareBusy(false);
    }
  };

  const handleToggleCompare = () => {
    const next = !compareOpen;
    setCompareOpen(next);
    if (next) {
      setShowCustomInputs(false);
      setShowDateInput(false);
      if (compareMode === 'count' && !compareCountRes) {
        runCountCompare();
      } else if (compareMode === 'date' && !compareDateRes) {
        runDateCompare();
      }
    }
  };

  const handlePickPeriod = (range: '7d' | '1m' | '1y') => {
    setPeriodMenuOpen(false);
    setCompareOpen(false);
    setShowCustomInputs(false);
    setShowDateInput(false);
    setSelectedBarDate(null);
    setSelectedLineDate(null);
    onSelectRange(range);
  };

  const handleOpenSearchDate = () => {
    setCompareOpen(false);
    setShowCustomInputs(false);
    setShowDateInput(true);
    setSelectedBarDate(null);
    setSelectedLineDate(null);
  };

  const handleOpenCustom = () => {
    setCompareOpen(false);
    setShowDateInput(false);
    setShowCustomInputs(true);
    setSelectedBarDate(null);
    setSelectedLineDate(null);
  };

  const handleSearchSingleDate = () => {
    const iso = parseDMYToIso(singleDate);
    if (!iso) {
      Alert.alert('Invalid Date', 'Use DD-MM-YYYY format (e.g. 23-12-2026).');
      return;
    }
    setSelectedBarDate(null);
    setSelectedLineDate(null);
    onSelectRange('date', iso, iso);
  };

  const handleApplyCustom = () => {
    const isoStart = parseDMYToIso(startDate);
    const isoEnd = parseDMYToIso(endDate);
    if (!isoStart || !isoEnd) {
      Alert.alert('Invalid Date', 'Use DD-MM-YYYY format (e.g. 01-12-2026).');
      return;
    }
    if (isoStart > isoEnd) {
      Alert.alert('Invalid Date Range', 'From date must be before or equal to To date.');
      return;
    }
    setSelectedBarDate(null);
    setSelectedLineDate(null);
    onSelectRange('custom', isoStart, isoEnd);
  };

  const handlePickCount = (cnt: number) => {
    setSelectedBarDate(null);
    setSelectedLineDate(null);
    onSelectCount(cnt);
  };

  const selectedBarIdx = selectedBarDate
    ? dateBars.findIndex((d) => d.date === selectedBarDate)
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
  const activeLinePoint =
    activeLineIdx >= 0 ? linePointsAsc[activeLineIdx] : undefined;

  // Prepare date comparison rows
  const dateCompareRows = (() => {
    if (!compareDateRes) return [];
    const mapA = new Map(compareDateRes.a.countBars.map((b) => [b.count, b]));
    const mapB = new Map(compareDateRes.b.countBars.map((b) => [b.count, b]));
    const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).sort((x, y) => y - x);
    return keys.map((k) => {
      const a = mapA.get(k);
      const b = mapB.get(k);
      const priceA = a?.latestPrice ?? null;
      const priceB = b?.latestPrice ?? null;
      const diff = priceA !== null && priceB !== null ? priceB - priceA : null;
      return {
        count: k,
        label: a?.countLabel || b?.countLabel || formatCount(k),
        priceA,
        priceB,
        diff,
      };
    });
  })();

  // Prepare single-line SVG coordinates + gradient area path
  const mappedLinePoints = linePointsAsc.map((pt, idx) => ({
    ...pt,
    cx: getX(idx, linePointsAsc.length),
    cy: getY(pt.price),
  }));
  const areaPath =
    mappedLinePoints.length > 1
      ? `M ${mappedLinePoints[0].cx} ${padTop + linePlotH} ` +
        mappedLinePoints.map((pt) => `L ${pt.cx} ${pt.cy}`).join(' ') +
        ` L ${mappedLinePoints[mappedLinePoints.length - 1].cx} ${padTop + linePlotH} Z`
      : '';

  // Prepare count compare dual-line chart data
  const cmpSeriesA =
    compareCountRes?.lineSeries.find((s) => s.count === compareCountA) ?? null;
  const cmpSeriesB =
    compareCountRes?.lineSeries.find((s) => s.count === compareCountB) ?? null;
  const cmpDates = Array.from(
    new Set([
      ...(cmpSeriesA?.points.map((p) => p.date) ?? []),
      ...(cmpSeriesB?.points.map((p) => p.date) ?? []),
    ])
  ).sort();
  const cmpAllPrices = [
    ...(cmpSeriesA?.points.map((p) => p.price) ?? []),
    ...(cmpSeriesB?.points.map((p) => p.price) ?? []),
  ];
  const cmpMin = cmpAllPrices.length ? Math.min(...cmpAllPrices) - 10 : 100;
  const cmpMax = cmpAllPrices.length ? Math.max(...cmpAllPrices) + 10 : 500;
  const cmpRange = Math.max(1, cmpMax - cmpMin);
  const cmpH = 196;
  const cmpPlotH = cmpH - padTop - padBottom;
  const getCmpY = (price: number) =>
    padTop + cmpPlotH - ((price - cmpMin) / cmpRange) * cmpPlotH;

  return (
    <View style={{ gap: 14 }}>
      {/* Analytics Filter Bar Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.titleWithIcon}>
            <View style={styles.titleIconBadge}>
              <Ionicons name="analytics-outline" size={16} color={COLORS.primary} />
            </View>
            <View>
              <Text style={styles.heading}>{t('priceAnalytics')}</Text>
              {windowLabel ? <Text style={styles.metaText}>{windowLabel}</Text> : null}
            </View>
          </View>
          {loading ? <ActivityIndicator size="small" color={COLORS.accent} /> : null}
        </View>

        {/* Balanced 2x2 Filter Grid: Row 1 (Period / Search Date), Row 2 (Compare / Custom) */}
        <View style={styles.filterGrid}>
          <View style={styles.filterGridRow}>
            {/* Row 1, Left: Period Dropdown (1 Week / 1 Month / 1 Year) */}
            <TouchableOpacity
              onPress={() => setPeriodMenuOpen(true)}
              style={[styles.filterPill, styles.filterPillHalf, periodActive && styles.filterPillActive]}
              accessibilityLabel="Select period"
            >
              <Ionicons
                name="calendar-outline"
                size={14}
                color={periodActive ? '#FFFFFF' : COLORS.primary}
              />
              <Text style={[styles.filterPillText, periodActive && styles.filterPillTextActive]} numberOfLines={1}>
                {t(`range_${activePeriodKey}`)}
              </Text>
              <Ionicons
                name="chevron-down"
                size={14}
                color={periodActive ? '#FFFFFF' : COLORS.textMuted}
              />
            </TouchableOpacity>

            {/* Row 1, Right: Search Date */}
            <TouchableOpacity
              onPress={handleOpenSearchDate}
              style={[styles.filterPill, styles.filterPillHalf, showDateInput && styles.filterPillActive]}
            >
              <Ionicons
                name="search-outline"
                size={14}
                color={showDateInput ? '#FFFFFF' : COLORS.textSecondary}
              />
              <Text style={[styles.filterPillText, showDateInput && styles.filterPillTextActive]} numberOfLines={1}>
                {t('range_date')}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.filterGridRow}>
            {/* Row 2, Left: Compare Button */}
            <TouchableOpacity
              onPress={handleToggleCompare}
              style={[styles.filterPill, styles.filterPillHalf, compareOpen && styles.filterPillAccent]}
            >
              <Ionicons
                name="git-compare-outline"
                size={14}
                color={compareOpen ? '#FFFFFF' : COLORS.accent}
              />
              <Text style={[styles.filterPillText, compareOpen && styles.filterPillTextActive]} numberOfLines={1}>
                {t('compare')}
              </Text>
            </TouchableOpacity>

            {/* Row 2, Right: Custom Range */}
            <TouchableOpacity
              onPress={handleOpenCustom}
              style={[styles.filterPill, styles.filterPillHalf, showCustomInputs && styles.filterPillActive]}
            >
              <Ionicons
                name="options-outline"
                size={14}
                color={showCustomInputs ? '#FFFFFF' : COLORS.textSecondary}
              />
              <Text style={[styles.filterPillText, showCustomInputs && styles.filterPillTextActive]} numberOfLines={1}>
                {t('range_custom')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Date Input Panel */}
        {showDateInput && (
          <View style={styles.inputPanel}>
            <Text style={styles.dateLabel}>{t('range_date')} (DD-MM-YYYY)</Text>
            <View style={styles.customRow}>
              <TextInput
                style={[styles.input, { flex: 1.5 }]}
                value={singleDate}
                onChangeText={setSingleDate}
                placeholder="DD-MM-YYYY"
                placeholderTextColor="#64748B"
                selectionColor={COLORS.accent}
                cursorColor={COLORS.accent}
                underlineColorAndroid="transparent"
              />
              <TouchableOpacity style={styles.applyBtn} onPress={handleSearchSingleDate}>
                <Ionicons name="search" size={14} color="#FFFFFF" />
                <Text style={styles.applyBtnText}>{t('searchDateBtn')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Custom Range Input Panel */}
        {showCustomInputs && (
          <View style={styles.inputPanel}>
            <View style={styles.customRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.dateLabel}>{t('fromDate')} (DD-MM-YYYY)</Text>
                <TextInput
                  style={styles.input}
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="DD-MM-YYYY"
                  placeholderTextColor="#64748B"
                  selectionColor={COLORS.accent}
                  cursorColor={COLORS.accent}
                  underlineColorAndroid="transparent"
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.dateLabel}>{t('toDate')} (DD-MM-YYYY)</Text>
                <TextInput
                  style={styles.input}
                  value={endDate}
                  onChangeText={setEndDate}
                  placeholder="DD-MM-YYYY"
                  placeholderTextColor="#64748B"
                  selectionColor={COLORS.accent}
                  cursorColor={COLORS.accent}
                  underlineColorAndroid="transparent"
                />
              </View>
            </View>
            <TouchableOpacity style={styles.applyBtn} onPress={handleApplyCustom}>
              <Text style={styles.applyBtnText}>{t('applyRange')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Period Dropdown Modal */}
      <Modal
        visible={periodMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPeriodMenuOpen(false)}
      >
        <Pressable style={styles.dropdownBackdrop} onPress={() => setPeriodMenuOpen(false)}>
          <View style={styles.dropdownSheet}>
            <Text style={styles.dropdownTitle}>{t('selectPeriod')}</Text>
            {PERIOD_OPTIONS.map((opt) => {
              const selected = activePeriodKey === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  onPress={() => handlePickPeriod(opt)}
                  style={[styles.dropdownOption, selected && styles.dropdownOptionActive]}
                >
                  <Text
                    style={[
                      styles.dropdownOptionText,
                      selected && styles.dropdownOptionTextActive,
                    ]}
                  >
                    {t(`range_${opt}`)}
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

      {/* Compare Panel */}
      {compareOpen && (
        <FadeInView duration={260} offset={10}>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.subHeading}>{t('compareTitle')}</Text>
            <View style={styles.segmented}>
              <TouchableOpacity
                onPress={() => {
                  setCompareMode('date');
                  if (!compareDateRes) runDateCompare();
                }}
                style={[styles.segBtn, compareMode === 'date' && styles.segBtnActive]}
              >
                <Text style={[styles.segText, compareMode === 'date' && styles.segTextActive]}>
                  {t('compareByDate')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setCompareMode('count');
                  if (!compareCountRes) runCountCompare();
                }}
                style={[styles.segBtn, compareMode === 'count' && styles.segBtnActive]}
              >
                <Text style={[styles.segText, compareMode === 'count' && styles.segTextActive]}>
                  {t('compareByCount')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {compareError ? <Text style={styles.errorText}>{compareError}</Text> : null}

          {compareMode === 'date' ? (
            <View style={{ gap: 10 }}>
              <View style={styles.customRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.dateLabel}>{t('dateA')} (DD-MM-YYYY)</Text>
                  <TextInput
                    style={styles.input}
                    value={compareDateA}
                    onChangeText={setCompareDateA}
                    placeholder="DD-MM-YYYY"
                    placeholderTextColor="#64748B"
                    selectionColor={COLORS.accent}
                    cursorColor={COLORS.accent}
                    underlineColorAndroid="transparent"
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.dateLabel}>{t('dateB')} (DD-MM-YYYY)</Text>
                  <TextInput
                    style={styles.input}
                    value={compareDateB}
                    onChangeText={setCompareDateB}
                    placeholder="DD-MM-YYYY"
                    placeholderTextColor="#64748B"
                    selectionColor={COLORS.accent}
                    cursorColor={COLORS.accent}
                    underlineColorAndroid="transparent"
                  />
                </View>
              </View>
              <TouchableOpacity style={styles.applyBtn} onPress={runDateCompare} disabled={compareBusy}>
                {compareBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.applyBtnText}>{t('compare')}</Text>
                )}
              </TouchableOpacity>

              {compareDateRes && (
                <View style={styles.compareTable}>
                  <View style={styles.compareTableHeader}>
                    <Text style={[styles.th, { flex: 1 }]}>{t('countLabel')}</Text>
                    <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>
                      {compareDateRes.a.meta.searchedDate
                        ? formatDateDMY(compareDateRes.a.meta.searchedDate)
                        : compareDateA}
                    </Text>
                    <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>
                      {compareDateRes.b.meta.searchedDate
                        ? formatDateDMY(compareDateRes.b.meta.searchedDate)
                        : compareDateB}
                    </Text>
                    <Text style={[styles.th, { flex: 0.9, textAlign: 'right' }]}>{t('diffLabel')}</Text>
                  </View>
                  {dateCompareRows.length === 0 ? (
                    <Text style={styles.empty}>No price records found for these dates.</Text>
                  ) : (
                    dateCompareRows.map((r) => {
                      const diffColor =
                        r.diff === null || r.diff === 0
                          ? COLORS.textMuted
                          : r.diff > 0
                            ? UP_COLOR
                            : DOWN_COLOR;
                      return (
                        <View key={r.count} style={styles.compareTableRow}>
                          <Text style={[styles.tdCount, { flex: 1 }]}>{r.label}c</Text>
                          <Text style={[styles.tdVal, { flex: 1, textAlign: 'right' }]}>
                            {r.priceA !== null ? formatINR(r.priceA) : '—'}
                          </Text>
                          <Text style={[styles.tdVal, { flex: 1, textAlign: 'right' }]}>
                            {r.priceB !== null ? formatINR(r.priceB) : '—'}
                          </Text>
                          <Text style={[styles.tdDiff, { flex: 0.9, textAlign: 'right', color: diffColor }]}>
                            {r.diff === null
                              ? '—'
                              : r.diff > 0
                                ? `+${formatINR(r.diff)}`
                                : r.diff < 0
                                  ? `-${formatINR(Math.abs(r.diff))}`
                                  : formatINR(0)}
                          </Text>
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <View style={{ gap: 6 }}>
                <Text style={styles.dateLabel}>{t('countA')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.pillRow}>
                    {availableCounts.map((cnt) => {
                      const active = compareCountA === cnt;
                      return (
                        <TouchableOpacity
                          key={`cmpA-${cnt}`}
                          onPress={() => {
                            setCompareCountA(cnt);
                            runCountCompare(cnt, compareCountB);
                          }}
                          style={[
                            styles.chip,
                            active && { backgroundColor: COMPARE_A_COLOR, borderColor: COMPARE_A_COLOR },
                          ]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {formatCount(cnt)}c
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
              <View style={{ gap: 6 }}>
                <Text style={styles.dateLabel}>{t('countB')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.pillRow}>
                    {availableCounts.map((cnt) => {
                      const active = compareCountB === cnt;
                      return (
                        <TouchableOpacity
                          key={`cmpB-${cnt}`}
                          onPress={() => {
                            setCompareCountB(cnt);
                            runCountCompare(compareCountA, cnt);
                          }}
                          style={[
                            styles.chip,
                            active && { backgroundColor: COMPARE_B_COLOR, borderColor: COMPARE_B_COLOR },
                          ]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {formatCount(cnt)}c
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              {compareBusy ? (
                <ActivityIndicator color={COLORS.accent} style={{ paddingVertical: 14 }} />
              ) : cmpAllPrices.length > 0 ? (
                <>
                  <View style={styles.cmpSummaryRow}>
                    <View style={[styles.cmpSummaryCard, { borderLeftColor: COMPARE_A_COLOR }]}>
                      <Text style={styles.statLabel}>{formatCount(compareCountA)}c Latest</Text>
                      <Text style={[styles.statValue, { color: COMPARE_A_COLOR }]}>
                        {formatINR(cmpSeriesA?.latest ?? 0)}
                      </Text>
                    </View>
                    <View style={[styles.cmpSummaryCard, { borderLeftColor: COMPARE_B_COLOR }]}>
                      <Text style={styles.statLabel}>{formatCount(compareCountB)}c Latest</Text>
                      <Text style={[styles.statValue, { color: COMPARE_B_COLOR }]}>
                        {formatINR(cmpSeriesB?.latest ?? 0)}
                      </Text>
                    </View>
                  </View>

                  <Svg width="100%" height={cmpH} viewBox={`0 0 ${width} ${cmpH}`}>
                    {[0, 0.5, 1].map((frac) => {
                      const y = padTop + frac * cmpPlotH;
                      const labelVal = Math.round(cmpMax - frac * cmpRange);
                      return (
                        <React.Fragment key={frac}>
                          <Line
                            x1={padLeft}
                            y1={y}
                            x2={width - padRight}
                            y2={y}
                            stroke="#E5EDF5"
                            strokeWidth="1"
                            strokeDasharray="4 4"
                          />
                          <SvgText
                            x={width - padRight + 8}
                            y={y + 3.5}
                            fontSize="9.5"
                            fontFamily={CURRENCY_FONT}
                            fill={COLORS.textMuted}
                          >
                            {formatINR(labelVal)}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}
                    {[
                      { s: cmpSeriesA, color: COMPARE_A_COLOR },
                      { s: cmpSeriesB, color: COMPARE_B_COLOR },
                    ].map(({ s, color }, i) => {
                      if (!s || s.points.length === 0) return null;
                      const pts = s.points.map((pt) => {
                        const idx = cmpDates.indexOf(pt.date);
                        return { cx: getX(Math.max(0, idx), cmpDates.length), cy: getCmpY(pt.price) };
                      });
                      const poly = pts.map((p) => `${p.cx},${p.cy}`).join(' ');
                      return (
                        <React.Fragment key={`cmp-line-${i}`}>
                          <Polyline
                            fill="none"
                            stroke={color}
                            strokeWidth="2.3"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            points={poly}
                          />
                          {pts.map((p, k) => {
                            const isLast = k === pts.length - 1;
                            if (pts.length > 31) {
                              const step = Math.ceil(pts.length / 20);
                              if (k % step !== 0 && !isLast) return null;
                            }
                            return (
                              <Circle
                                key={`cmp-dot-${i}-${k}`}
                                cx={p.cx}
                                cy={p.cy}
                                r={isLast ? 4 : pts.length > 15 ? 2.5 : 3}
                                fill={color}
                                stroke="#FFFFFF"
                                strokeWidth={isLast ? 1.6 : 1.2}
                              />
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                    {cmpDates.length > 0 && (
                      <>
                        <SvgText x={padLeft} y={cmpH - 6} fontSize="9.5" fill={COLORS.textMuted}>
                          {formatChartDateDM(cmpDates[0])}
                        </SvgText>
                        {cmpDates.length > 2 && (
                          <SvgText
                            x={padLeft + plotW / 2}
                            y={cmpH - 6}
                            fontSize="9.5"
                            fill={COLORS.textMuted}
                            textAnchor="middle"
                          >
                            {formatChartDateDM(cmpDates[Math.floor(cmpDates.length / 2)])}
                          </SvgText>
                        )}
                        {cmpDates.length > 1 && (
                          <SvgText
                            x={width - padRight}
                            y={cmpH - 6}
                            fontSize="9.5"
                            fill={COLORS.textMuted}
                            textAnchor="end"
                          >
                            {formatChartDateDM(cmpDates[cmpDates.length - 1])}
                          </SvgText>
                        )}
                      </>
                    )}
                  </Svg>
                </>
              ) : (
                <Text style={styles.empty}>No comparison data for this period.</Text>
              )}
            </View>
          )}
        </View>
        </FadeInView>
      )}

      {/* Searched Particular Date — SAME rate card table layout as Live Rates above */}
      {analytics?.meta?.range === 'date' && analytics.meta.searchedDate && (
        <View style={styles.rateCard}>
          <View style={styles.rateCardHeader}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.rateCardTitle}>
                {t('pricesOnDate', { date: formatDateDMY(analytics.meta.searchedDate) })}
              </Text>
            </View>
            <View style={styles.brandRow}>
              <Image source={require('../../assets/logo.jpg')} style={styles.brandLogo} />
              <Text style={styles.brandTag}>{t('appName')}</Text>
            </View>
          </View>

          {analytics.meta.exactDateMatch === false && countBars[0]?.latestDate ? (
            <View style={styles.carryBanner}>
              <Ionicons name="information-circle-outline" size={15} color={COLORS.warning} />
              <Text style={styles.carryText}>
                {t('carriedForwardNote', { date: formatDateDMY(countBars[0].latestDate) })}
              </Text>
            </View>
          ) : null}

          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 1.2 }]}>{t('countLabel')}</Text>
            <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>{t('priceLabel')}</Text>
            <Text style={[styles.th, { flex: 0.9, textAlign: 'right' }]}>{t('dateColumn')}</Text>
          </View>

          {countBars.length === 0 ? (
            <Text style={styles.empty}>
              No price records on or before {formatDateDMY(analytics.meta.searchedDate)}.
            </Text>
          ) : (
            [...countBars]
              .sort((a, b) => b.count - a.count)
              .map((b, idx, arr) => (
                <View
                  key={b.count}
                  style={[
                    styles.tableRow,
                    idx === arr.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <Text style={[styles.tdCount, { flex: 1.2 }]} numberOfLines={1}>
                    {formatCount(b.count)} Count
                  </Text>
                  <Text style={[styles.tdPrice, { flex: 1, textAlign: 'right' }]}>
                    {formatINR(b.latestPrice)}
                  </Text>
                  <Text style={[styles.tdDate, { flex: 0.9, textAlign: 'right' }]}>
                    {formatDateDMY(b.latestDate)}
                  </Text>
                </View>
              ))
          )}
        </View>
      )}

      {/* Stock-Style Bar Graph (Date-Wise Prices for Selected Count) */}
      <View style={styles.card} onLayout={handleChartLayout}>
        <View style={styles.tickerHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.tickerLabel}>
              {formatCount(activeDisplayCount)} Count · {t('barGraphTitle')}
            </Text>
            <View style={styles.tickerPriceRow}>
              <Text style={styles.tickerPrice}>
                {selectedBarPoint ? formatINR(selectedBarPoint.price) : formatINR(latestPrice)}
              </Text>
              {selectedBarPoint ? (
                <View style={styles.activeBadge}>
                  <Text style={[styles.activeBadgeText, { color: selectedBarColor }]}>
                    {formatChartDateDM(selectedBarPoint.date)}
                  </Text>
                </View>
              ) : (
                <View style={[styles.deltaChip, { backgroundColor: periodDeltaBg }]}>
                  <Text style={[styles.deltaChipText, { color: periodDeltaColor }]}>
                    {deltaBadgeLabel}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pillRow}>
            {availableCounts.map((cnt) => {
              const active = activeDisplayCount === cnt;
              return (
                <TouchableOpacity
                  key={cnt}
                  onPress={() => handlePickCount(cnt)}
                  style={[styles.chip, active && styles.chipAccentActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {formatCount(cnt)}c
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {dateBars.length === 0 ? (
          <Text style={styles.empty}>No date-wise price records in this period.</Text>
        ) : (() => {
          // Color bars strictly by price tier: Low (Red), Medium (Yellow/Amber), High (Green)
          const minBarPrice = barPrices.length ? Math.min(...barPrices) : 0;
          const maxBarPrice = barPrices.length ? Math.max(...barPrices) : 0;
          const barPriceSpan = maxBarPrice - minBarPrice;
          const getPriceTier = (price: number): 'low' | 'mid' | 'high' => {
            if (barPriceSpan <= 0) return 'mid';
            const ratio = (price - minBarPrice) / barPriceSpan;
            if (ratio < 0.34) return 'low';
            if (ratio < 0.67) return 'mid';
            return 'high';
          };

          const avgVal = barPrices.length
            ? Math.round(barPrices.reduce((s, p) => s + p, 0) / barPrices.length)
            : 0;
          const avgY =
            avgVal > 0 ? padTop + barPlotH - ((avgVal - minBarBase) / barRange) * barPlotH : null;

          return (
            <TransitionView triggerKey={`bar-${activeDisplayCount}-${activeRange}-${dateBars.length}`}>
              {/* Horizontally scrollable bars with fixed right-side Y-axis */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={barSvgW > visibleBarW}
                  style={{ flex: 1 }}
                  contentContainerStyle={{ width: barSvgW }}
                >
                  <Svg width={barSvgW} height={barHeight} viewBox={`0 0 ${barSvgW} ${barHeight}`}>
                    <Defs>
                      <LinearGradient id="barGradHigh" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#22C55E" stopOpacity="1" />
                        <Stop offset="1" stopColor="#15803D" stopOpacity="0.86" />
                      </LinearGradient>
                      <LinearGradient id="barGradMid" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#FACC15" stopOpacity="1" />
                        <Stop offset="1" stopColor="#D97706" stopOpacity="0.9" />
                      </LinearGradient>
                      <LinearGradient id="barGradLow" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor="#EF4444" stopOpacity="1" />
                        <Stop offset="1" stopColor="#DC2626" stopOpacity="0.86" />
                      </LinearGradient>
                    </Defs>

                    {/* Horizontal gridlines + grounded baseline floor */}
                    {[0, 0.33, 0.66, 1].map((frac) => {
                      const y = padTop + frac * barPlotH;
                      const isFloor = frac === 1;
                      return (
                        <Line
                          key={frac}
                          x1={0}
                          y1={y}
                          x2={barSvgW}
                          y2={y}
                          stroke={isFloor ? '#CBD5E1' : '#E6EEF5'}
                          strokeWidth={isFloor ? 1.2 : 1}
                          strokeDasharray={isFloor ? undefined : '4 4'}
                        />
                      );
                    })}

                    {/* Subtle average reference line */}
                    {avgY !== null && avgY > padTop + 8 && avgY < padTop + barPlotH - 8 && (
                      <Line
                        x1={0}
                        y1={avgY}
                        x2={barSvgW}
                        y2={avgY}
                        stroke="#64748B"
                        strokeWidth="1"
                        strokeDasharray="2 3"
                        opacity={0.55}
                      />
                    )}

                    {dateBars.map((pt, idx) => {
                      const slotX = barInnerPad / 2 + idx * slotW;
                      const x = slotX + (slotW - barW) / 2;
                      const h = Math.max(6, ((pt.price - minBarBase) / barRange) * barPlotH);
                      const y = padTop + barPlotH - h;
                      const isSelected = selectedBarPoint?.date === pt.date;
                      const tier = getPriceTier(pt.price);
                      const gradFill =
                        tier === 'high'
                          ? 'url(#barGradHigh)'
                          : tier === 'low'
                            ? 'url(#barGradLow)'
                            : 'url(#barGradMid)';
                      const labelColor =
                        tier === 'high'
                          ? '#15803D'
                          : tier === 'low'
                            ? '#B91C1C'
                            : '#B45309';

                      return (
                        <React.Fragment key={pt.date}>
                          <Rect
                            x={slotX}
                            y={0}
                            width={slotW}
                            height={barHeight}
                            fill="transparent"
                            onPress={() => setSelectedBarDate((prev) => (prev === pt.date ? null : pt.date))}
                          />
                          {isSelected && (
                            <Rect
                              x={slotX + 2}
                              y={padTop - 2}
                              width={Math.max(6, slotW - 4)}
                              height={barPlotH + 2}
                              rx={5}
                              fill={COLORS.primaryLight}
                              opacity={0.75}
                            />
                          )}
                          <Rect
                            x={x}
                            y={y}
                            width={barW}
                            height={h}
                            rx={Math.min(5, barW / 2)}
                            fill={gradFill}
                            opacity={selectedBarDate ? (isSelected ? 1 : 0.34) : 0.96}
                            onPress={() => setSelectedBarDate((prev) => (prev === pt.date ? null : pt.date))}
                          />
                          <Rect
                            x={x + 1}
                            y={y}
                            width={Math.max(2, barW - 2)}
                            height={2.2}
                            rx={1}
                            fill="#FFFFFF"
                            opacity={selectedBarDate && !isSelected ? 0.1 : 0.35}
                          />
                          {!isSelected && (
                            <SvgText
                              x={x + barW / 2}
                              y={Math.max(12, y - 6)}
                              fontSize={slotW < 36 ? '7' : '8.2'}
                              fontWeight="700"
                              fontFamily={CURRENCY_FONT}
                              fill={labelColor}
                              textAnchor="middle"
                            >
                              {formatINR(pt.price)}
                            </SvgText>
                          )}
                          <SvgText
                            x={x + barW / 2}
                            y={barHeight - 6}
                            fontSize={slotW < 36 ? '6.6' : '7.8'}
                            fontWeight={isSelected ? '700' : '500'}
                            fill={isSelected ? COLORS.primaryDark : COLORS.textMuted}
                            textAnchor="middle"
                          >
                            {formatChartDateDM(pt.date)}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}

                    {selectedBarPoint && selectedBarIdx >= 0 && selectedBarDate ? (() => {
                      const centerX = barInnerPad / 2 + selectedBarIdx * slotW + slotW / 2;
                      const tipW = 108;
                      const tipH = 22;
                      const tipX = Math.max(4, Math.min(barSvgW - tipW - 4, centerX - tipW / 2));
                      return (
                        <>
                          <Rect x={tipX} y={1} width={tipW} height={tipH} rx={6} fill={COLORS.primaryDark} />
                          <SvgText
                            x={tipX + tipW / 2}
                            y={15.5}
                            fontSize="9.5"
                            fontWeight="700"
                            fontFamily={CURRENCY_FONT}
                            fill="#FFFFFF"
                            textAnchor="middle"
                          >
                            {formatChartDateDM(selectedBarPoint.date)} · {formatINR(selectedBarPoint.price)}
                          </SvgText>
                        </>
                      );
                    })() : null}
                  </Svg>
                </ScrollView>

                {/* Pinned Right-Side Y-Axis */}
                <Svg width={yAxisW} height={barHeight} viewBox={`0 0 ${yAxisW} ${barHeight}`}>
                  {[0, 0.33, 0.66, 1].map((frac) => {
                    const y = padTop + frac * barPlotH;
                    const labelVal = Math.round(maxBarVal - frac * barRange);
                    return (
                      <SvgText
                        key={`by-${frac}`}
                        x={6}
                        y={y + 3.5}
                        fontSize="9"
                        fontFamily={CURRENCY_FONT}
                        fill={COLORS.textMuted}
                      >
                        {formatINR(labelVal)}
                      </SvgText>
                    );
                  })}
                </Svg>
              </View>

              {/* Clean Price-Tier Legend + Scroll Hint + Avg Strip */}
              <View style={styles.barLegendRow}>
                <View style={styles.barLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#DC2626' }]} />
                  <Text style={styles.barLegendText}>Low</Text>
                </View>
                <View style={styles.barLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#EAB308' }]} />
                  <Text style={styles.barLegendText}>Medium</Text>
                </View>
                <View style={styles.barLegendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#16A34A' }]} />
                  <Text style={styles.barLegendText}>High</Text>
                </View>
                {avgVal > 0 ? (
                  <View style={styles.avgPill}>
                    <Text style={styles.avgPillText}>Avg {formatINR(avgVal)}</Text>
                  </View>
                ) : null}
              </View>
            </TransitionView>
          );
        })()}
      </View>

      {/* Stock-Style Line Graph — SINGLE-SELECT */}
      <View style={styles.card}>
        <View style={styles.tickerHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.tickerLabel}>
              {formatCount(activeDisplayCount)} Count · {t('lineGraphTitle')}
            </Text>
            <View style={styles.tickerPriceRow}>
              <Text style={styles.tickerPrice}>
                {activeLinePoint ? formatINR(activeLinePoint.price) : formatINR(latestPrice)}
              </Text>
              {activeLinePoint ? (
                <View style={styles.activeBadge}>
                  <Text style={[styles.activeBadgeText, { color: COLORS.primaryDark }]}>
                    {formatChartDateDM(activeLinePoint.date)}
                  </Text>
                </View>
              ) : (
                <View style={[styles.deltaChip, { backgroundColor: periodDeltaBg }]}>
                  <Text style={[styles.deltaChipText, { color: periodDeltaColor }]}>
                    {deltaBadgeLabel}
                  </Text>
                </View>
              )}
            </View>
          </View>
          {linePrices.length > 0 ? (
            <View style={styles.rangeMiniBox}>
              <Text style={styles.rangeMiniText}>
                H <Text style={{ color: UP_COLOR, fontFamily: CURRENCY_FONT }}>{formatINR(maxPrice)}</Text>
              </Text>
              <Text style={styles.rangeMiniText}>
                L <Text style={{ color: DOWN_COLOR, fontFamily: CURRENCY_FONT }}>{formatINR(minPrice)}</Text>
              </Text>
            </View>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pillRow}>
            {availableCounts.map((cnt) => {
              const active = activeDisplayCount === cnt;
              return (
                <TouchableOpacity
                  key={`line-${cnt}`}
                  onPress={() => handlePickCount(cnt)}
                  style={[styles.chip, active && styles.chipPrimaryActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {formatCount(cnt)}c
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {linePrices.length === 0 ? (
          <Text style={styles.empty}>No trend data for selected count.</Text>
        ) : (
          <TransitionView triggerKey={`line-${activeDisplayCount}-${activeRange}-${linePrices.length}`}>
            <View
              {...linePanResponder.panHandlers}
              {...(Platform.OS === 'web'
                ? ({
                    onMouseMove: (e: {
                      clientX?: number;
                      currentTarget?: { getBoundingClientRect?: () => { left: number } };
                      nativeEvent: { offsetX?: number; locationX?: number };
                    }) => {
                      const rect = e.currentTarget?.getBoundingClientRect?.();
                      if (typeof e.clientX === 'number' && rect) {
                        updateLineFromX(e.clientX - rect.left);
                      } else if (typeof e.nativeEvent?.offsetX === 'number') {
                        updateLineFromX(e.nativeEvent.offsetX);
                      }
                    },
                    onMouseLeave: () => setSelectedLineDate(null),
                  } as Record<string, unknown>)
                : {})}
              style={{ width: '100%', cursor: Platform.OS === 'web' ? 'crosshair' : undefined } as Record<string, unknown>}
            >
            <Svg width="100%" height={lineHeight} viewBox={`0 0 ${width} ${lineHeight}`}>
              <Defs>
                <LinearGradient id="stockAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={lineTrendColor} stopOpacity="0.22" />
                  <Stop offset="1" stopColor={lineTrendColor} stopOpacity="0.01" />
                </LinearGradient>
              </Defs>

              {[0, 0.5, 1].map((frac) => {
                const y = padTop + frac * linePlotH;
                const labelVal = Math.round(maxLineVal - frac * lineRange);
                return (
                  <React.Fragment key={frac}>
                    <Line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#E5EDF5"
                      strokeWidth="1"
                      strokeDasharray={frac === 1 ? undefined : '4 4'}
                    />
                    <SvgText
                      x={width - padRight + 8}
                      y={y + 3.5}
                      fontSize="9.5"
                      fontFamily={CURRENCY_FONT}
                      fill={COLORS.textMuted}
                    >
                      {formatINR(labelVal)}
                    </SvgText>
                  </React.Fragment>
                );
              })}

              {areaPath ? <Path d={areaPath} fill="url(#stockAreaGrad)" /> : null}

              {mappedLinePoints.length > 1 && (
                <Polyline
                  fill="none"
                  stroke={lineTrendColor}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={mappedLinePoints.map((p) => `${p.cx},${p.cy}`).join(' ')}
                />
              )}

              {/* Crisp dotted data points along the line */}
              {mappedLinePoints.map((pt, idx) => {
                const isLast = idx === mappedLinePoints.length - 1;
                const isActive = pt.date === selectedLineDate;
                if (isActive) return null;
                if (mappedLinePoints.length > 31) {
                  const step = Math.ceil(mappedLinePoints.length / 20);
                  if (idx % step !== 0 && !isLast) return null;
                }
                if (isLast && !selectedLineDate) {
                  return (
                    <React.Fragment key={`dot-${pt.date}`}>
                      <Circle cx={pt.cx} cy={pt.cy} r={7.5} fill={lineTrendColor} opacity={0.18} />
                      <Circle
                        cx={pt.cx}
                        cy={pt.cy}
                        r={4.2}
                        fill={lineTrendColor}
                        stroke="#FFFFFF"
                        strokeWidth={1.8}
                      />
                    </React.Fragment>
                  );
                }
                return (
                  <Circle
                    key={`dot-${pt.date}`}
                    cx={pt.cx}
                    cy={pt.cy}
                    r={mappedLinePoints.length > 15 ? 2.8 : 3.4}
                    fill={lineTrendColor}
                    stroke="#FFFFFF"
                    strokeWidth={1.4}
                  />
                );
              })}

              {/* Crosshair on tap */}
              {activeLineIdx >= 0 && activeLinePoint && (
                <>
                  <Line
                    x1={getX(activeLineIdx, sampleDates.length)}
                    y1={padTop}
                    x2={getX(activeLineIdx, sampleDates.length)}
                    y2={padTop + linePlotH}
                    stroke={lineTrendColor}
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <Circle
                    cx={getX(activeLineIdx, sampleDates.length)}
                    cy={getY(activeLinePoint.price)}
                    r={6.5}
                    fill={lineTrendColor}
                    opacity={0.2}
                  />
                  <Circle
                    cx={getX(activeLineIdx, sampleDates.length)}
                    cy={getY(activeLinePoint.price)}
                    r={4}
                    fill={lineTrendColor}
                    stroke="#FFFFFF"
                    strokeWidth={1.8}
                  />
                </>
              )}

              {sampleDates.length > 0 && (
                <>
                  <SvgText x={padLeft} y={lineHeight - 6} fontSize="9.5" fill={COLORS.textMuted}>
                    {formatChartDateDM(sampleDates[0])}
                  </SvgText>
                  {sampleDates.length > 2 && (
                    <SvgText
                      x={padLeft + plotW / 2}
                      y={lineHeight - 6}
                      fontSize="9.5"
                      fill={COLORS.textMuted}
                      textAnchor="middle"
                    >
                      {formatChartDateDM(sampleDates[Math.floor(sampleDates.length / 2)])}
                    </SvgText>
                  )}
                  {sampleDates.length > 1 && (
                    <SvgText
                      x={width - padRight}
                      y={lineHeight - 6}
                      fontSize="9.5"
                      fill={COLORS.textMuted}
                      textAnchor="end"
                    >
                      {formatChartDateDM(sampleDates[sampleDates.length - 1])}
                    </SvgText>
                  )}
                </>
              )}

              {activeLineIdx >= 0 && activeLinePoint && selectedLineDate ? (() => {
                const pointX = getX(activeLineIdx, sampleDates.length);
                const tipW = 114;
                const tipH = 22;
                const tipX = Math.max(
                  padLeft,
                  Math.min(width - padRight - tipW, pointX - tipW / 2)
                );
                return (
                  <>
                    <Rect x={tipX} y={1} width={tipW} height={tipH} rx={6} fill={COLORS.primaryDark} />
                    <SvgText
                      x={tipX + tipW / 2}
                      y={15.5}
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily={CURRENCY_FONT}
                      fill="#FFFFFF"
                      textAnchor="middle"
                    >
                      {formatChartDateDM(selectedLineDate)} · {formatINR(activeLinePoint.price)}
                    </SvgText>
                  </>
                );
              })() : null}
            </Svg>
            </View>
          </TransitionView>
        )}
      </View>

      {/* Price Trend Comparison Card (10d / 15d / 1m / 6m / 1y dropdown) */}
      <PriceTrendCard
        availableCounts={availableCounts}
        formatCount={formatCount}
        initialCount={activeDisplayCount}
        categoryId={categoryId}
        isAdmin={isAdmin}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...SHADOW,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: '#0B2545',
    letterSpacing: -0.1,
  },
  subHeading: {
    fontSize: 14,
    fontFamily: FONTS.bold,
    color: '#0B2545',
    letterSpacing: -0.1,
  },
  metaText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: '#B45309',
    marginTop: 1,
  },
  filterGrid: {
    gap: 8,
  },
  filterGridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillHalf: {
    flex: 1,
    minWidth: 0,
  },
  barLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 8,
    marginTop: 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  barLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  barLegendText: {
    fontSize: 11,
    fontFamily: FONTS.semiBold,
    color: COLORS.textMuted,
  },
  avgPill: {
    marginLeft: 'auto',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  avgPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
    color: COLORS.textSecondary,
  },
  filterPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterPillAccent: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  filterPillText: {
    fontSize: 12.5,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  inputPanel: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.divider,
    gap: 8,
  },
  dateLabel: {
    fontSize: 11.5,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
    letterSpacing: 0.2,
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    minWidth: 0,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.text,
    backgroundColor: '#FFFFFF',
  },
  applyBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 13,
  },
  dropdownBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 39, 68, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dropdownSheet: {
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
  dropdownTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  dropdownOptionActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.goldSoft,
  },
  dropdownOptionText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.text,
  },
  dropdownOptionTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '800',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.neutralBg,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  segBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  errorText: {
    fontSize: 12.5,
    color: COLORS.danger,
    fontWeight: '600',
    backgroundColor: COLORS.dangerBg,
    padding: 8,
    borderRadius: 8,
  },
  compareTable: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  compareTableHeader: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  compareTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  tdVal: {
    fontSize: 13.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
    color: COLORS.text,
  },
  tdDiff: {
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
  },
  cmpSummaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cmpSummaryCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.divider,
    borderLeftWidth: 4,
    gap: 2,
  },
  rateCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  rateCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 9,
  },
  rateCardTitle: {
    fontSize: 15,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    flexShrink: 1,
    letterSpacing: -0.15,
  },
  rateCardDate: {
    fontSize: 12.5,
    color: COLORS.primaryDark,
    marginTop: 2,
    fontFamily: FONTS.bold,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandLogo: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  brandTag: {
    backgroundColor: '#0284C7',
    borderWidth: 1,
    borderColor: '#0369A1',
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 11,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 9,
  },
  carryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  carryText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.warning,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 9,
    paddingHorizontal: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    marginBottom: 2,
  },
  th: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    color: '#B45309',
    textTransform: 'uppercase',
    letterSpacing: 0.45,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  tdCount: {
    fontSize: 13.5,
    fontFamily: FONTS.bold,
    color: '#0B2545',
  },
  tdPrice: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#047857',
    fontFamily: CURRENCY_FONT,
  },
  tdDate: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipPrimaryActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipAccentActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  chipText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: '#0B2545',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  activeBadge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activeBadgeText: {
    fontSize: 12.5,
    fontFamily: FONTS.bold,
  },
  tickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  tickerLabel: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: '#B45309',
    letterSpacing: 0.15,
  },
  tickerPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  tickerPrice: {
    fontSize: 19,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
    color: '#047857',
  },
  deltaChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  deltaChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
  },
  rangeMiniBox: {
    alignItems: 'flex-end',
    gap: 2,
    paddingTop: 2,
  },
  rangeMiniText: {
    fontSize: 11.5,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
  },
  statStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: COLORS.divider,
    alignItems: 'center',
    gap: 2,
  },
  statLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 13.5,
    fontWeight: '800',
    fontFamily: CURRENCY_FONT,
    color: COLORS.text,
  },
  empty: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 18,
  },
});
