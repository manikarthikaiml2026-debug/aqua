import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { CountAnalyticsSection } from '../components/CountAnalyticsSection';
import { AdminSection } from '../components/DrawerMenu';
import { COLORS, CURRENCY_FONT, formatINR } from '../theme';
import {
  AnalyticsRange,
  BuyerItem,
  CategoryItem,
  PaginatedResult,
  PriceAnalyticsPayload,
  PriceItem,
} from '../types';

interface AdminWorkspaceProps {
  categories: CategoryItem[];
  activeTab: AdminSection;
  onChangeTab: (tab: AdminSection) => void;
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
  countLabel?: string;
  price: number;
  region: string;
  date: string;
}

function parseCountInput(raw: string): { count: number; countLabel: string } | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (cleaned === '20-30') return { count: 30, countLabel: '20-30' };
  const rangeMatch = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(cleaned);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0 || a >= b) {
      return null;
    }
    const mid = Number(((a + b) / 2).toFixed(2));
    return { count: mid, countLabel: `${rangeMatch[1]}-${rangeMatch[2]}` };
  }
  const num = Number(cleaned);
  if (Number.isFinite(num) && num > 0 && num <= 1000) {
    return { count: num, countLabel: num === 30 ? '20-30' : String(num) };
  }
  return null;
}

export function AdminWorkspace({
  categories,
  activeTab: tab,
  onChangeTab: setTab,
  onRefreshPublicData,
}: AdminWorkspaceProps) {
  const [busy, setBusy] = useState(false);

  // Analytics (default 10d, lazy-load other ranges on demand)
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditMeta, setAuditMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });

  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('10d');
  const [selectedCounts, setSelectedCounts] = useState<number[]>([100, 90, 80]);
  const [analyticsPayload, setAnalyticsPayload] = useState<PriceAnalyticsPayload | null>(null);
  const analyticsCache = useRef<Map<string, PriceAnalyticsPayload>>(new Map());
  const [historyRows, setHistoryRows] = useState<PriceHistoryRow[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyMeta, setHistoryMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });

  // Bulk price editor (Karnataka KA)
  const priceCategories = categories.filter((c) => c.type === 'price_list');
  const [selectedPriceCatId, setSelectedPriceCatId] = useState<string>(
    priceCategories[0]?._id ?? ''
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

  // Categories & WhatsApp settings
  const [catPage, setCatPage] = useState(1);
  const [adminCategories, setAdminCategories] = useState<CategoryItem[]>([]);
  const [catMeta, setCatMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });
  const [catForm, setCatForm] = useState({
    slug: '',
    nameEn: '',
    nameTe: '',
    nameKn: '',
    type: 'buyers' as 'price_list' | 'buyers' | 'calculator',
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
        counts?: number[];
        startDate?: string;
        endDate?: string;
      }
    ) => {
      const targetRange = opts?.range ?? analyticsRange;
      const targetCounts = opts?.counts ?? selectedCounts;
      const cacheKey = `${selectedPriceCatId}:${targetRange}:${targetCounts.join(',')}:${opts?.startDate || ''}:${opts?.endDate || ''}`;

      setBusy(true);
      try {
        let priceData = analyticsCache.current.get(cacheKey);
        if (!priceData) {
          const params = new URLSearchParams({
            range: targetRange,
            counts: targetCounts.join(','),
          });
          if (selectedPriceCatId) params.set('categoryId', selectedPriceCatId);
          if (targetRange === 'date' && opts?.startDate) {
            params.set('date', opts.startDate);
          } else if (targetRange === 'custom' && opts?.startDate && opts?.endDate) {
            params.set('startDate', opts.startDate);
            params.set('endDate', opts.endDate);
          }
          const res = await apiClient.get<{ data: PriceAnalyticsPayload }>(
            `/admin/analytics/price-updates?${params.toString()}`
          );
          priceData = res.data;
          analyticsCache.current.set(cacheKey, priceData);
        }

        const histParams = new URLSearchParams({
          page: String(histPage),
          limit: '6',
          region: 'KA',
          startDate: priceData.meta.startDate,
          endDate: priceData.meta.endDate,
        });
        if (selectedPriceCatId) histParams.set('categoryId', selectedPriceCatId);

        const [sumRes, logsRes, histRes] = await Promise.all([
          apiClient.get<{ data: AnalyticsSummary }>('/admin/analytics/summary?days=10'),
          apiClient.get<PaginatedResult<AuditLogItem>>(`/admin/audit-logs?page=${page}&limit=6`),
          apiClient.get<PaginatedResult<PriceHistoryRow>>(
            `/admin/price-history?${histParams.toString()}`
          ),
        ]);

        setAnalyticsPayload(priceData);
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
    [analyticsRange, selectedCounts, selectedPriceCatId]
  );

  const loadPricesForEditor = useCallback(async (catId: string) => {
    if (!catId) return;
    setBusy(true);
    try {
      const res = await apiClient.get<{ data: { items: PriceItem[] } }>(
        `/prices?categoryId=${catId}`
      );
      if (res.data.items.length > 0) {
        setPriceDrafts(
          [...res.data.items]
            .sort((a, b) => b.count - a.count)
            .map((item) => ({
              count: item.countLabel || (item.count === 30 ? '20-30' : String(item.count)),
              price: String(item.price),
            }))
        );
      } else {
        setPriceDrafts(
          [100, 90, 80, 70, 60, 50, 40, 30].map((c) => ({
            count: c === 30 ? '20-30' : String(c),
            price: '',
          }))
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
      const [catsRes, waRes] = await Promise.all([
        apiClient.get<PaginatedResult<CategoryItem>>(`/admin/categories?page=${page}&limit=6`),
        apiClient.get<{ data: { number: string; defaultMessage: string } }>(
          '/admin/settings/whatsapp'
        ),
      ]);
      setAdminCategories(catsRes.data);
      setCatPage(catsRes.pagination.page);
      setCatMeta(catsRes.pagination);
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
    if (tab === 'prices') loadPricesForEditor(selectedPriceCatId);
    if (tab === 'buyers') loadBuyers(1);
    if (tab === 'settings') loadSettings(1);
  }, [tab, selectedPriceCatId, loadAnalytics, loadPricesForEditor, loadBuyers, loadSettings]);

  const handleSavePrices = async () => {
    if (!selectedPriceCatId) return;
    const parsed: Array<{ count: number; countLabel: string; price: number }> = [];
    for (let i = 0; i < priceDrafts.length; i += 1) {
      const row = priceDrafts[i];
      if (!row.count.trim() && !row.price.trim()) continue;
      const parsedCount = parseCountInput(row.count);
      const priceVal = Number(row.price);
      if (!parsedCount || !Number.isFinite(priceVal) || priceVal < 0 || row.price.trim() === '') {
        Alert.alert(
          'Validation',
          `Invalid entry on row ${i + 1} ("${row.count || '?'}"). Use numbers (e.g. 40) or ranges (e.g. 20-30, 30-40) with a valid price.`
        );
        return;
      }
      parsed.push({ ...parsedCount, price: priceVal });
    }

    if (parsed.length === 0) {
      Alert.alert('Validation', 'Enter at least one valid count and price');
      return;
    }

    setBusy(true);
    try {
      await apiClient.put('/admin/prices/bulk', {
        categoryId: selectedPriceCatId,
        region: 'KA',
        items: parsed,
      });
      const mergedCounts = Array.from(
        new Set([...selectedCounts, ...parsed.map((p) => p.count)])
      ).sort((a, b) => b - a);
      setSelectedCounts(mergedCounts);
      analyticsCache.current.clear();
      await Promise.all([
        loadPricesForEditor(selectedPriceCatId),
        loadAnalytics(1, 1, { counts: mergedCounts }),
        onRefreshPublicData(),
      ]);
      Alert.alert('Saved', 'Prices updated & 10-day history recorded.');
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
          ...(catForm.nameKn.trim() ? { kn: catForm.nameKn.trim() } : {}),
        },
      });
      setCatForm({ slug: '', nameEn: '', nameTe: '', nameKn: '', type: 'buyers' });
      await Promise.all([loadSettings(1), onRefreshPublicData()]);
      Alert.alert('Added', 'Category added to mobile menu.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to add category');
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
        {(['analytics', 'prices', 'buyers', 'settings'] as AdminSection[]).map((tKey) => (
          <TouchableOpacity
            key={tKey}
            onPress={() => setTab(tKey)}
            style={[styles.tabBtn, tab === tKey && styles.tabBtnActive]}
          >
            <Text
              style={[styles.tabText, tab === tKey && styles.tabTextActive]}
              numberOfLines={1}
            >
              {tKey.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {busy && <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 8 }} />}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {tab === 'analytics' && (
          <View style={{ gap: 12 }}>
            <CountAnalyticsSection
              analytics={analyticsPayload}
              activeRange={analyticsRange}
              selectedCounts={selectedCounts}
              loading={busy}
              onSelectRange={(nextRange, startDate, endDate) => {
                setAnalyticsRange(nextRange);
                loadAnalytics(auditPage, 1, { range: nextRange, startDate, endDate });
              }}
              onToggleCount={(count) => {
                const exists = selectedCounts.includes(count);
                let next = exists
                  ? selectedCounts.filter((c) => c !== count)
                  : [...selectedCounts, count];
                if (next.length === 0) next = [count];
                next.sort((a, b) => b - a);
                setSelectedCounts(next);
                loadAnalytics(auditPage, historyPage, { counts: next });
              }}
            />

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Price Updates Log (Paged)</Text>
              {historyRows.length === 0 ? (
                <Text style={styles.muted}>No updates recorded for this range.</Text>
              ) : (
                historyRows.map((row) => (
                  <View key={row._id} style={styles.listRow}>
                    <Text style={styles.listTitle}>
                      {row.date.split('-').reverse().join('/')} ·{' '}
                      {row.countLabel || (row.count === 30 ? '20-30' : row.count)}c
                    </Text>
                    <Text style={styles.badge}>{formatINR(row.price)}</Text>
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
                    {log.entityType} · {new Date(log.createdAt).toLocaleString('en-GB')}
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
            <Text style={styles.sectionTitle}>Update Count Prices (INR/kg)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {priceCategories.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  onPress={() => setSelectedPriceCatId(c._id)}
                  style={[styles.pill, selectedPriceCatId === c._id && styles.pillActive]}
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

            {priceDrafts.map((row, idx) => (
              <View key={idx} style={styles.priceInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={row.count}
                  keyboardType="default"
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
                onPress={() => setPriceDrafts((prev) => [...prev, { count: '', price: '' }])}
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
                  <Text style={styles.muted}>
                    {b.phone} · WA: {b.whatsappNumber}
                  </Text>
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
              <TextInput
                style={styles.input}
                placeholder="Kannada Title (optional)"
                value={catForm.nameKn}
                onChangeText={(v) => setCatForm((p) => ({ ...p, nameKn: v }))}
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
              <Text style={styles.sectionTitle}>Default WhatsApp Number</Text>
              <TextInput
                style={styles.input}
                placeholder="Primary WhatsApp (e.g. 919845011223)"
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
    backgroundColor: COLORS.card,
    margin: 12,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBtn: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 9 },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  tabTextActive: { color: '#FFFFFF' },
  scrollContent: { paddingHorizontal: 12, paddingBottom: 30, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: COLORS.card,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiNum: { fontSize: 22, fontWeight: '800', color: COLORS.primary },
  kpiLabel: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  card: {
    backgroundColor: COLORS.card,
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
    borderBottomColor: COLORS.surface,
  },
  auditRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.surface, gap: 2 },
  listTitle: { fontSize: 13, fontWeight: '600', color: COLORS.text, flex: 1 },
  muted: { fontSize: 12, color: COLORS.textMuted },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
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
    backgroundColor: COLORS.surface,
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
    backgroundColor: COLORS.surface,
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
  pageBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  pageBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: COLORS.surface },
  pageBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
});
