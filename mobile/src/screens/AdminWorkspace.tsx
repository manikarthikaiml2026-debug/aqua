import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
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
import { apiClient, ApiError } from '../api/client';
import {
  StateBarPoint,
  StateLineSeries,
  StatePriceBarChart,
  StatePriceLineChart,
} from '../components/AdminPriceCharts';
import { AdminSection } from '../components/DrawerMenu';
import { COLORS } from '../theme';
import { BuyerItem, CategoryItem, PaginatedResult, PriceItem, StateItem } from '../types';

type AdminTab = AdminSection;
type AnalyticsRange = '7d' | '10d' | '1m' | '1y' | 'custom';

interface AdminWorkspaceProps {
  categories: CategoryItem[];
  states: StateItem[];
  activeTab: AdminTab;
  onChangeTab: (tab: AdminTab) => void;
  onRefreshPublicData: () => Promise<void>;
}

interface AnalyticsSummary {
  sellButtonClicks: number;
  callClicks: number;
  whatsappClicks: number;
  activeBuyers: number;
  activeCategories: number;
  topBuyers: Array<{ buyerId: string; name: string; clicks: number }>;
}

interface AuditLogItem {
  _id: string;
  entityType: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface PriceHistoryRow {
  _id: string;
  count: number;
  price: number;
  region: string;
  date: string;
  recordedAt: string;
}

const RANGE_OPTIONS: Array<{ key: AnalyticsRange; label: string }> = [
  { key: '7d', label: '1 Week' },
  { key: '10d', label: '10 Days' },
  { key: '1m', label: '1 Month' },
  { key: '1y', label: '1 Year' },
  { key: 'custom', label: 'Custom' },
];

const ANALYTICS_COUNTS = [30, 40, 50, 60, 70, 80, 90, 100];

export function AdminWorkspace({
  categories,
  states,
  activeTab: tab,
  onChangeTab: setTab,
  onRefreshPublicData,
}: AdminWorkspaceProps) {
  const [busy, setBusy] = useState(false);

  // Analytics & state-wise price update graphs
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditMeta, setAuditMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });

  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('10d');
  const [analyticsRegion, setAnalyticsRegion] = useState<string>('ALL');
  const [analyticsCount, setAnalyticsCount] = useState<number>(40);
  const [customStart, setCustomStart] = useState<string>(
    new Date(Date.now() - 9 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(new Date().toISOString().slice(0, 10));
  const [stateBars, setStateBars] = useState<StateBarPoint[]>([]);
  const [lineSeries, setLineSeries] = useState<StateLineSeries[]>([]);
  const [rangeWindowLabel, setRangeWindowLabel] = useState<string>('10d');
  const [historyRows, setHistoryRows] = useState<PriceHistoryRow[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyMeta, setHistoryMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });

  // Bulk price editor (state-wise)
  const priceCategories = categories.filter((c) => c.type === 'price_list');
  const [selectedPriceCatId, setSelectedPriceCatId] = useState<string>(
    priceCategories[0]?._id ?? ''
  );
  const [selectedStateCode, setSelectedStateCode] = useState<string>(
    states[0]?.code ?? 'AP'
  );
  const [priceDrafts, setPriceDrafts] = useState<Array<{ count: string; price: string }>>([]);

  // Paginated buyers
  const [buyersPage, setBuyersPage] = useState(1);
  const [buyers, setBuyers] = useState<BuyerItem[]>([]);
  const [buyersMeta, setBuyersMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });
  const [buyerForm, setBuyerForm] = useState({
    categoryId: categories[0]?._id ?? '',
    name: '',
    phone: '',
    whatsappNumber: '',
    address: '',
    note: '',
  });

  // Categories & Settings
  const [catPage, setCatPage] = useState(1);
  const [adminCategories, setAdminCategories] = useState<CategoryItem[]>([]);
  const [catMeta, setCatMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });
  const [catForm, setCatForm] = useState({
    slug: '',
    nameEn: '',
    nameTe: '',
    type: 'buyers' as 'price_list' | 'buyers' | 'calculator',
  });

  const [weatherForm, setWeatherForm] = useState({
    provider: 'open-meteo' as 'open-meteo' | 'openweathermap' | 'weatherapi' | 'custom',
    apiUrl: 'https://api.open-meteo.com/v1/forecast',
    apiKey: '',
    maskedApiKey: '',
    locationName: 'Bhimavaram',
    defaultLat: '16.5449',
    defaultLon: '81.5212',
  });

  const [waForm, setWaForm] = useState({
    number: '',
    defaultMessage: 'I am interested in selling my prawns/fish harvest.',
  });

  useEffect(() => {
    if (!selectedPriceCatId && priceCategories[0]?._id) {
      setSelectedPriceCatId(priceCategories[0]._id);
    }
    if (!buyerForm.categoryId && categories[0]?._id) {
      setBuyerForm((prev) => ({ ...prev, categoryId: categories[0]._id }));
    }
  }, [categories, priceCategories, selectedPriceCatId, buyerForm.categoryId]);

  const loadAnalytics = useCallback(
    async (
      page = 1,
      histPage = 1,
      opts?: {
        range?: AnalyticsRange;
        region?: string;
        count?: number;
        start?: string;
        end?: string;
      }
    ) => {
      const targetRange = opts?.range ?? analyticsRange;
      const targetRegion = opts?.region ?? analyticsRegion;
      const targetCount = opts?.count ?? analyticsCount;
      const startDate = opts?.start ?? customStart;
      const endDate = opts?.end ?? customEnd;

      if (targetRange === 'custom' && (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
        Alert.alert('Invalid Date', 'Please enter dates in YYYY-MM-DD format.');
        return;
      }

      setBusy(true);
      try {
        const analyticsParams = new URLSearchParams({
          range: targetRange,
          region: targetRegion,
          count: String(targetCount),
        });
        if (selectedPriceCatId) analyticsParams.set('categoryId', selectedPriceCatId);
        if (targetRange === 'custom') {
          analyticsParams.set('startDate', startDate);
          analyticsParams.set('endDate', endDate);
        }

        const priceUpdateRes = await apiClient.get<{
          data: {
            meta: { startDate: string; endDate: string; range: string };
            stateBars: StateBarPoint[];
            lineSeries: StateLineSeries[];
          };
        }>(`/admin/analytics/price-updates?${analyticsParams.toString()}`);

        const histParams = new URLSearchParams({
          page: String(histPage),
          limit: '6',
          count: String(targetCount),
          region: targetRegion,
          startDate: priceUpdateRes.data.meta.startDate,
          endDate: priceUpdateRes.data.meta.endDate,
        });
        if (selectedPriceCatId) histParams.set('categoryId', selectedPriceCatId);

        const [sumRes, logsRes, histRes] = await Promise.all([
          apiClient.get<{ data: AnalyticsSummary }>('/admin/analytics/summary?days=10'),
          apiClient.get<PaginatedResult<AuditLogItem>>(`/admin/audit-logs?page=${page}&limit=6`),
          apiClient.get<PaginatedResult<PriceHistoryRow>>(
            `/admin/price-history?${histParams.toString()}`
          ),
        ]);

        setStateBars(priceUpdateRes.data.stateBars);
        setLineSeries(priceUpdateRes.data.lineSeries);
        setRangeWindowLabel(
          `${priceUpdateRes.data.meta.startDate} → ${priceUpdateRes.data.meta.endDate}`
        );

        setSummary(sumRes.data);
        setAuditLogs(logsRes.data);
        setAuditPage(logsRes.pagination.page);
        setAuditMeta(logsRes.pagination);

        setHistoryRows(histRes.data);
        setHistoryPage(histRes.pagination.page);
        setHistoryMeta(histRes.pagination);
      } catch (err) {
        Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to load analytics');
      } finally {
        setBusy(false);
      }
    },
    [
      analyticsCount,
      analyticsRange,
      analyticsRegion,
      customEnd,
      customStart,
      selectedPriceCatId,
    ]
  );

  const loadPricesForEditor = useCallback(async (catId: string, stateCode: string) => {
    if (!catId) return;
    setBusy(true);
    try {
      const res = await apiClient.get<{ data: { items: PriceItem[] } }>(
        `/prices?categoryId=${catId}&region=${stateCode}`
      );
      if (res.data.items.length > 0) {
        setPriceDrafts(
          res.data.items.map((item) => ({
            count: String(item.count),
            price: String(item.price),
          }))
        );
      } else {
        setPriceDrafts(
          [30, 40, 50, 60, 70, 80, 90, 100].map((c) => ({ count: String(c), price: '' }))
        );
      }
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to load prices');
    } finally {
      setBusy(false);
    }
  }, []);

  const loadBuyers = useCallback(async (page = 1) => {
    setBusy(true);
    try {
      const res = await apiClient.get<PaginatedResult<BuyerItem>>(
        `/admin/buyers?page=${page}&limit=6`
      );
      setBuyers(res.data);
      setBuyersPage(res.pagination.page);
      setBuyersMeta(res.pagination);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to load buyers');
    } finally {
      setBusy(false);
    }
  }, []);

  const loadSettings = useCallback(async (page = 1) => {
    setBusy(true);
    try {
      const [catsRes, weatherRes, waRes] = await Promise.all([
        apiClient.get<PaginatedResult<CategoryItem>>(`/admin/categories?page=${page}&limit=6`),
        apiClient.get<{
          data: {
            provider: 'open-meteo' | 'openweathermap' | 'weatherapi' | 'custom';
            apiUrl: string;
            maskedApiKey: string;
            locationName: string;
            defaultLat: number;
            defaultLon: number;
          };
        }>('/admin/settings/weather'),
        apiClient.get<{ data: { number: string; defaultMessage: string } }>(
          '/admin/settings/whatsapp'
        ),
      ]);
      setAdminCategories(catsRes.data);
      setCatPage(catsRes.pagination.page);
      setCatMeta(catsRes.pagination);
      setWeatherForm((prev) => ({
        ...prev,
        provider: weatherRes.data.provider,
        apiUrl: weatherRes.data.apiUrl,
        maskedApiKey: weatherRes.data.maskedApiKey,
        locationName: weatherRes.data.locationName,
        defaultLat: String(weatherRes.data.defaultLat),
        defaultLon: String(weatherRes.data.defaultLon),
        apiKey: '',
      }));
      setWaForm({
        number: waRes.data.number || '',
        defaultMessage: waRes.data.defaultMessage || '',
      });
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to load settings');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'analytics') loadAnalytics(1, 1);
    if (tab === 'prices') loadPricesForEditor(selectedPriceCatId, selectedStateCode);
    if (tab === 'buyers') loadBuyers(1);
    if (tab === 'settings') loadSettings(1);
  }, [tab, selectedPriceCatId, selectedStateCode, loadAnalytics, loadPricesForEditor, loadBuyers, loadSettings]);

  const handleSavePrices = async () => {
    if (!selectedPriceCatId) return;
    const parsed = priceDrafts
      .map((row) => ({
        count: Number(row.count),
        price: Number(row.price),
      }))
      .filter((row) => Number.isFinite(row.count) && row.count > 0 && Number.isFinite(row.price) && row.price >= 0);

    if (parsed.length === 0) {
      Alert.alert('Validation', 'Enter at least one valid count and price');
      return;
    }

    setBusy(true);
    try {
      await apiClient.put('/admin/prices/bulk', {
        categoryId: selectedPriceCatId,
        region: selectedStateCode,
        items: parsed,
      });
      await onRefreshPublicData();
      Alert.alert('Saved', `Prices updated for ${selectedStateCode} & 10-day history recorded.`);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save prices');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBuyer = async () => {
    if (!buyerForm.name.trim() || !buyerForm.phone.trim() || !buyerForm.address.trim()) {
      Alert.alert('Validation', 'Name, phone, and address are required');
      return;
    }
    setBusy(true);
    try {
      await apiClient.post('/admin/buyers', {
        ...buyerForm,
        whatsappNumber: buyerForm.whatsappNumber.trim() || buyerForm.phone.trim(),
      });
      setBuyerForm((prev) => ({
        ...prev,
        name: '',
        phone: '',
        whatsappNumber: '',
        address: '',
        note: '',
      }));
      await Promise.all([loadBuyers(1), onRefreshPublicData()]);
      Alert.alert('Added', 'Buyer added successfully.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to add buyer');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBuyer = async (id: string) => {
    setBusy(true);
    try {
      await apiClient.delete(`/admin/buyers/${id}`);
      await Promise.all([loadBuyers(buyersPage), onRefreshPublicData()]);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to delete buyer');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async () => {
    if (!catForm.slug.trim() || !catForm.nameEn.trim()) {
      Alert.alert('Validation', 'Slug and English name are required');
      return;
    }
    setBusy(true);
    try {
      await apiClient.post('/admin/categories', {
        slug: catForm.slug.trim().toLowerCase(),
        type: catForm.type,
        sortOrder: adminCategories.length + 1,
        name: {
          en: catForm.nameEn.trim(),
          ...(catForm.nameTe.trim() ? { te: catForm.nameTe.trim() } : {}),
        },
      });
      setCatForm({ slug: '', nameEn: '', nameTe: '', type: 'buyers' });
      await Promise.all([loadSettings(1), onRefreshPublicData()]);
      Alert.alert('Added', 'Category added to mobile menu.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to add category');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWeather = async () => {
    setBusy(true);
    try {
      await apiClient.put('/admin/settings/weather', {
        provider: weatherForm.provider,
        apiUrl: weatherForm.apiUrl.trim(),
        ...(weatherForm.apiKey.trim() ? { apiKey: weatherForm.apiKey.trim() } : {}),
        locationName: weatherForm.locationName.trim(),
        defaultLat: Number(weatherForm.defaultLat),
        defaultLon: Number(weatherForm.defaultLon),
      });
      await Promise.all([loadSettings(catPage), onRefreshPublicData()]);
      Alert.alert('Saved', 'Weather API settings updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save weather API');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWhatsapp = async () => {
    setBusy(true);
    try {
      await apiClient.put('/admin/settings/whatsapp', waForm);
      await onRefreshPublicData();
      Alert.alert('Saved', 'Primary WhatsApp settings updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save WhatsApp');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabRow}>
        {(['analytics', 'prices', 'buyers', 'settings'] as AdminTab[]).map((tKey) => (
          <TouchableOpacity
            key={tKey}
            onPress={() => setTab(tKey)}
            style={[styles.tabBtn, tab === tKey && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === tKey && styles.tabTextActive]}>
              {tKey.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {busy && <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 8 }} />}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {tab === 'analytics' && (
          <View style={{ gap: 12 }}>
            {/* State-Wise Price Update Analytics Controls */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Price Update Analytics (State-Wise)</Text>

              <Text style={styles.muted}>Time Period:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {RANGE_OPTIONS.map((opt) => {
                  const active = analyticsRange === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => {
                        setAnalyticsRange(opt.key);
                        if (opt.key !== 'custom') {
                          loadAnalytics(auditPage, 1, { range: opt.key });
                        }
                      }}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {analyticsRange === 'custom' && (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <View style={styles.priceInputRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Start (YYYY-MM-DD)"
                      value={customStart}
                      onChangeText={setCustomStart}
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="End (YYYY-MM-DD)"
                      value={customEnd}
                      onChangeText={setCustomEnd}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => loadAnalytics(auditPage, 1, { range: 'custom' })}
                  >
                    <Text style={styles.primaryBtnText}>Apply Custom Range</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={[styles.muted, { marginTop: 6 }]}>State:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {[{ code: 'ALL', name: 'All States' }, ...states].map((st) => {
                  const active = analyticsRegion === st.code;
                  return (
                    <TouchableOpacity
                      key={st.code}
                      onPress={() => {
                        setAnalyticsRegion(st.code);
                        loadAnalytics(auditPage, 1, { region: st.code });
                      }}
                      style={[
                        styles.pill,
                        active && { backgroundColor: COLORS.accent },
                      ]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {st.code}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.muted, { marginTop: 6 }]}>Count:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {ANALYTICS_COUNTS.map((cnt) => {
                  const active = analyticsCount === cnt;
                  return (
                    <TouchableOpacity
                      key={cnt}
                      onPress={() => {
                        setAnalyticsCount(cnt);
                        loadAnalytics(auditPage, 1, { count: cnt });
                      }}
                      style={[styles.pill, active && styles.pillActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {cnt}c
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* First: Bar Graph */}
            <StatePriceBarChart
              bars={stateBars}
              selectedRegion={analyticsRegion}
              onSelectRegion={(reg) => {
                setAnalyticsRegion(reg);
                loadAnalytics(auditPage, 1, { region: reg });
              }}
            />

            {/* Below Bar Graph: Line Graph */}
            <StatePriceLineChart series={lineSeries} rangeLabel={rangeWindowLabel} />

            {/* Paginated Price Updates in Range */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Price Updates Log ({analyticsRegion} · {analyticsCount}c)
              </Text>
              {historyRows.length === 0 ? (
                <Text style={styles.muted}>No updates recorded for this range.</Text>
              ) : (
                historyRows.map((row) => (
                  <View key={row._id} style={styles.listRow}>
                    <Text style={styles.listTitle}>
                      {row.date} · {row.region} · {row.count}c
                    </Text>
                    <Text style={styles.badge}>₹{row.price}</Text>
                  </View>
                ))
              )}
              <PaginationBar
                page={historyPage}
                meta={historyMeta}
                onPrev={() => loadAnalytics(auditPage, historyPage - 1)}
                onNext={() => loadAnalytics(auditPage, historyPage + 1)}
              />
            </View>

            {summary && (
              <>
                <View style={styles.kpiGrid}>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiNum}>{summary.sellButtonClicks}</Text>
                    <Text style={styles.kpiLabel}>Sell Clicks (10d)</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiNum}>{summary.callClicks}</Text>
                    <Text style={styles.kpiLabel}>Call Clicks</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiNum}>{summary.whatsappClicks}</Text>
                    <Text style={styles.kpiLabel}>WhatsApp Clicks</Text>
                  </View>
                  <View style={styles.kpiCard}>
                    <Text style={styles.kpiNum}>{summary.activeBuyers}</Text>
                    <Text style={styles.kpiLabel}>Active Buyers</Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Top Buyers (10 Days)</Text>
                  {summary.topBuyers.length === 0 ? (
                    <Text style={styles.muted}>No buyer clicks recorded yet.</Text>
                  ) : (
                    summary.topBuyers.map((b) => (
                      <View key={b.buyerId} style={styles.listRow}>
                        <Text style={styles.listTitle}>{b.name}</Text>
                        <Text style={styles.badge}>{b.clicks} clicks</Text>
                      </View>
                    ))
                  )}
                </View>
              </>
            )}

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Audit Logs (Server-Side Paged)</Text>
              {auditLogs.map((log) => (
                <View key={log._id} style={styles.auditRow}>
                  <Text style={styles.listTitle}>{log.summary}</Text>
                  <Text style={styles.muted}>
                    {log.entityType} · {new Date(log.createdAt).toLocaleString()}
                  </Text>
                </View>
              ))}
              <PaginationBar
                page={auditPage}
                meta={auditMeta}
                onPrev={() => loadAnalytics(auditPage - 1, historyPage)}
                onNext={() => loadAnalytics(auditPage + 1, historyPage)}
              />
            </View>
          </View>
        )}

        {tab === 'prices' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Update State-Wise Count Prices ({selectedStateCode} · INR/kg)
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {priceCategories.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => setSelectedPriceCatId(c._id)}
                  style={[
                    styles.pill,
                    selectedPriceCatId === c._id && styles.pillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      selectedPriceCatId === c._id && styles.pillTextActive,
                    ]}
                  >
                    {c.name.en}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.muted}>Select State:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {states.map((st) => (
                <TouchableOpacity
                  key={st.code}
                  onPress={() => setSelectedStateCode(st.code)}
                  style={[
                    styles.pill,
                    selectedStateCode === st.code && { backgroundColor: COLORS.accent },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      selectedStateCode === st.code && styles.pillTextActive,
                    ]}
                  >
                    {st.code} · {st.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {priceDrafts.map((row, idx) => (
              <View key={idx} style={styles.priceInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={row.count}
                  keyboardType="numeric"
                  placeholder="Count"
                  onChangeText={(val) =>
                    setPriceDrafts((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, count: val } : r))
                    )
                  }
                />
                <TextInput
                  style={[styles.input, { flex: 1.5 }]}
                  value={row.price}
                  keyboardType="numeric"
                  placeholder="Price ₹/kg"
                  onChangeText={(val) =>
                    setPriceDrafts((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, price: val } : r))
                    )
                  }
                />
              </View>
            ))}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.secondaryBtn, { flex: 1 }]}
                onPress={() =>
                  setPriceDrafts((prev) => [...prev, { count: '', price: '' }])
                }
              >
                <Text style={styles.secondaryBtnText}>+ Add Count</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1.5 }]}
                onPress={handleSavePrices}
              >
                <Text style={styles.primaryBtnText}>Save All Prices</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === 'buyers' && (
          <View style={{ gap: 12 }}>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Add New Buyer</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {categories
                  .filter((c) => c.type !== 'calculator')
                  .map((c) => (
                    <TouchableOpacity
                      key={c._id}
                      onPress={() => setBuyerForm((p) => ({ ...p, categoryId: c._id }))}
                      style={[
                        styles.pill,
                        buyerForm.categoryId === c._id && styles.pillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          buyerForm.categoryId === c._id && styles.pillTextActive,
                        ]}
                      >
                        {c.name.en}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </ScrollView>

              <TextInput
                style={styles.input}
                placeholder="Buyer Name"
                value={buyerForm.name}
                onChangeText={(v) => setBuyerForm((p) => ({ ...p, name: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Phone (+91...)"
                value={buyerForm.phone}
                onChangeText={(v) => setBuyerForm((p) => ({ ...p, phone: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="WhatsApp Number (digits, e.g. 9198...)"
                value={buyerForm.whatsappNumber}
                onChangeText={(v) => setBuyerForm((p) => ({ ...p, whatsappNumber: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Buyer Address"
                value={buyerForm.address}
                onChangeText={(v) => setBuyerForm((p) => ({ ...p, address: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Optional Note"
                value={buyerForm.note}
                onChangeText={(v) => setBuyerForm((p) => ({ ...p, note: v }))}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleAddBuyer}>
                <Text style={styles.primaryBtnText}>Add Buyer</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Buyers (Server-Side Paged)</Text>
              {buyers.map((b) => (
                <View key={b._id} style={styles.auditRow}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={styles.listTitle}>{b.name}</Text>
                    <TouchableOpacity onPress={() => handleDeleteBuyer(b._id)}>
                      <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.muted}>{b.phone} · WA: {b.whatsappNumber}</Text>
                  <Text style={styles.muted}>{b.address}</Text>
                </View>
              ))}
              <PaginationBar
                page={buyersPage}
                meta={buyersMeta}
                onPrev={() => loadBuyers(buyersPage - 1)}
                onNext={() => loadBuyers(buyersPage + 1)}
              />
            </View>
          </View>
        )}

        {tab === 'settings' && (
          <View style={{ gap: 12 }}>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Menu Categories</Text>
              <TextInput
                style={styles.input}
                placeholder="Slug (e.g. crab-buyers)"
                value={catForm.slug}
                autoCapitalize="none"
                onChangeText={(v) => setCatForm((p) => ({ ...p, slug: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="English Title"
                value={catForm.nameEn}
                onChangeText={(v) => setCatForm((p) => ({ ...p, nameEn: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Telugu Title (optional)"
                value={catForm.nameTe}
                onChangeText={(v) => setCatForm((p) => ({ ...p, nameTe: v }))}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                {(['price_list', 'buyers', 'calculator'] as const).map((tVal) => (
                  <TouchableOpacity
                    key={tVal}
                    onPress={() => setCatForm((p) => ({ ...p, type: tVal }))}
                    style={[styles.pill, catForm.type === tVal && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, catForm.type === tVal && styles.pillTextActive]}>
                      {tVal}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleAddCategory}>
                <Text style={styles.primaryBtnText}>Add Menu Category</Text>
              </TouchableOpacity>

              <View style={{ marginTop: 10 }}>
                {adminCategories.map((c) => (
                  <View key={c._id} style={styles.listRow}>
                    <Text style={styles.listTitle}>{c.name.en}</Text>
                    <Text style={styles.badge}>{c.type}</Text>
                  </View>
                ))}
                <PaginationBar
                  page={catPage}
                  meta={catMeta}
                  onPrev={() => loadSettings(catPage - 1)}
                  onNext={() => loadSettings(catPage + 1)}
                />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Weather API Configuration</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {(['open-meteo', 'openweathermap', 'weatherapi', 'custom'] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setWeatherForm((prev) => ({ ...prev, provider: p }))}
                    style={[styles.pill, weatherForm.provider === p && styles.pillActive]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        weatherForm.provider === p && styles.pillTextActive,
                      ]}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                placeholder="Weather API URL"
                value={weatherForm.apiUrl}
                autoCapitalize="none"
                onChangeText={(v) => setWeatherForm((p) => ({ ...p, apiUrl: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder={
                  weatherForm.maskedApiKey
                    ? `API Key (${weatherForm.maskedApiKey})`
                    : 'API Key (not needed for Open-Meteo)'
                }
                value={weatherForm.apiKey}
                secureTextEntry
                onChangeText={(v) => setWeatherForm((p) => ({ ...p, apiKey: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Location Name"
                value={weatherForm.locationName}
                onChangeText={(v) => setWeatherForm((p) => ({ ...p, locationName: v }))}
              />
              <View style={styles.priceInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Lat"
                  value={weatherForm.defaultLat}
                  keyboardType="numeric"
                  onChangeText={(v) => setWeatherForm((p) => ({ ...p, defaultLat: v }))}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Lon"
                  value={weatherForm.defaultLon}
                  keyboardType="numeric"
                  onChangeText={(v) => setWeatherForm((p) => ({ ...p, defaultLon: v }))}
                />
              </View>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveWeather}>
                <Text style={styles.primaryBtnText}>Save Weather API</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Default WhatsApp Number</Text>
              <TextInput
                style={styles.input}
                placeholder="Primary WhatsApp (e.g. 919848011223)"
                value={waForm.number}
                onChangeText={(v) => setWaForm((p) => ({ ...p, number: v }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Pre-filled message"
                value={waForm.defaultMessage}
                onChangeText={(v) => setWaForm((p) => ({ ...p, defaultMessage: v }))}
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveWhatsapp}>
                <Text style={styles.primaryBtnText}>Save WhatsApp Settings</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function PaginationBar({
  page,
  meta,
  onPrev,
  onNext,
}: {
  page: number;
  meta: { totalPages: number; hasPrev: boolean; hasNext: boolean };
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.pageBar}>
      <TouchableOpacity
        disabled={!meta.hasPrev}
        onPress={onPrev}
        style={[styles.pageBtn, !meta.hasPrev && { opacity: 0.4 }]}
      >
        <Text style={styles.pageBtnText}>Prev</Text>
      </TouchableOpacity>
      <Text style={styles.muted}>
        Page {page} / {meta.totalPages}
      </Text>
      <TouchableOpacity
        disabled={!meta.hasNext}
        onPress={onNext}
        style={[styles.pageBtn, !meta.hasNext && { opacity: 0.4 }]}
      >
        <Text style={styles.pageBtnText}>Next</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    margin: 12,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 9,
  },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  tabTextActive: { color: '#FFFFFF' },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 30, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiNum: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  kpiLabel: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  auditRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 2,
  },
  listTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text, flex: 1 },
  muted: { fontSize: 12, color: COLORS.textMuted },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    marginRight: 6,
  },
  pillActive: { backgroundColor: COLORS.primary },
  pillText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  pillTextActive: { color: '#FFFFFF' },
  priceInputRow: { flexDirection: 'row', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryBtn: {
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { color: COLORS.primaryDark, fontWeight: '700', fontSize: 14 },
  pageBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  pageBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  pageBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
});
