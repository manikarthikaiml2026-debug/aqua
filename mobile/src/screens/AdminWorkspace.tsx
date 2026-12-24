import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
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
import { FadeInView, TransitionView } from '../components/Motion';
import { COLORS, CURRENCY_FONT, FONTS, formatINR, LAYOUT, SHADOW } from '../theme';
import { formatDateDMY, formatTimestampDMY, parseDMYToIso, todayDMY } from '../utils/dateFormat';
import {
  AnalyticsRange,
  AuthUser,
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
  onAuthTokensUpdated?: (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => Promise<void>;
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

interface PriceDraftRow {
  count: string;
  price: string;
  /** Numeric count stored on server (undefined for unsaved new rows) */
  originalCount?: number;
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

function confirmAction(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    if (window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: onConfirm },
  ]);
}

export function AdminWorkspace({
  categories,
  activeTab: tab,
  onChangeTab: setTab,
  onRefreshPublicData,
  onAuthTokensUpdated,
}: AdminWorkspaceProps) {
  const [busy, setBusy] = useState(false);

  // Analytics (default 1m, single-select count)
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditMeta, setAuditMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });

  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('1m');
  const [selectedCount, setSelectedCount] = useState<number>(100);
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
  const [priceDrafts, setPriceDrafts] = useState<PriceDraftRow[]>([]);
  const [savedPriceSnapshot, setSavedPriceSnapshot] = useState<PriceDraftRow[]>([]);
  const [priceDate, setPriceDate] = useState<string>(todayDMY());

  // Paginated buyers
  const [buyersPage, setBuyersPage] = useState(1);
  const [buyers, setBuyers] = useState<BuyerItem[]>([]);
  const [buyersMeta, setBuyersMeta] = useState({ totalPages: 1, hasPrev: false, hasNext: false });
  const [editingBuyerId, setEditingBuyerId] = useState<string | null>(null);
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
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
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

  // Change admin password
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwShowCurrent, setPwShowCurrent] = useState(false);
  const [pwShowNew, setPwShowNew] = useState(false);
  const [pwShowConfirm, setPwShowConfirm] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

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
        count?: number;
        startDate?: string;
        endDate?: string;
      }
    ) => {
      const targetRange = opts?.range ?? analyticsRange;
      const targetCount = opts?.count ?? selectedCount;
      const cacheKey = `${selectedPriceCatId}:${targetRange}:${targetCount}:${opts?.startDate || ''}:${opts?.endDate || ''}`;

      setBusy(true);
      try {
        let priceData = analyticsCache.current.get(cacheKey);
        if (!priceData) {
          const params = new URLSearchParams({
            range: targetRange,
            counts: String(targetCount),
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
    [analyticsRange, selectedCount, selectedPriceCatId]
  );

  const loadPricesForEditor = useCallback(async (catId: string) => {
    if (!catId) return;
    setBusy(true);
    try {
      const res = await apiClient.get<{ data: { items: PriceItem[] } }>(
        `/prices?categoryId=${catId}`
      );
      if (res.data.items.length > 0) {
        const rows = [...res.data.items]
          .sort((a, b) => b.count - a.count)
          .map((item) => ({
            count: item.countLabel || (item.count === 30 ? '20-30' : String(item.count)),
            price: String(item.price),
            originalCount: item.count,
          }));
        setPriceDrafts(rows);
        setSavedPriceSnapshot(rows.map((r) => ({ ...r })));
      } else {
        const rows = [100, 90, 80, 70, 60, 50, 40, 30].map((c) => ({
          count: c === 30 ? '20-30' : String(c),
          price: '',
        }));
        setPriceDrafts(rows);
        setSavedPriceSnapshot(rows.map((r) => ({ ...r })));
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

  const handleBulkAdjustPrices = (delta: number) => {
    setPriceDrafts((prev) =>
      prev.map((row) => {
        if (!row.price.trim()) return row;
        const num = Number(row.price);
        if (!Number.isFinite(num)) return row;
        const nextVal = Math.max(0, Math.round(num + delta));
        return { ...row, price: String(nextVal) };
      })
    );
  };

  const handleResetPriceDrafts = () => {
    setPriceDrafts(savedPriceSnapshot.map((r) => ({ ...r })));
    setPriceDate(todayDMY());
  };

  const handleSavePrices = async () => {
    if (!selectedPriceCatId) return;
    const isoDate = parseDMYToIso(priceDate);
    if (!isoDate) {
      Alert.alert('Invalid Date', 'Use DD-MM-YYYY format for Price Date (e.g. 23-12-2026).');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const isBackdated = isoDate < todayIso;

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
        date: isoDate,
        items: parsed,
      });
      analyticsCache.current.clear();
      await Promise.all([
        loadPricesForEditor(selectedPriceCatId),
        loadAnalytics(1, 1, { count: parsed[0].count }),
        onRefreshPublicData(),
      ]);
      Alert.alert(
        'Saved',
        isBackdated
          ? `Prices recorded for ${formatDateDMY(isoDate)} (history updated without overwriting today's live rates).`
          : 'Prices updated & history recorded.'
      );
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save prices');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveCount = (row: PriceDraftRow, idx: number) => {
    // Unsaved row: just remove from local draft list
    if (row.originalCount === undefined) {
      setPriceDrafts((prev) => prev.filter((_, i) => i !== idx));
      return;
    }

    const displayLabel = row.count || String(row.originalCount);
    confirmAction(
      'Remove Count',
      `Remove ${displayLabel} Count from today's live prices? Previous days' history will stay intact.`,
      async () => {
        if (!selectedPriceCatId || row.originalCount === undefined) return;
        setBusy(true);
        try {
          await apiClient.delete(
            `/admin/prices/${selectedPriceCatId}/${encodeURIComponent(String(row.originalCount))}?region=KA`
          );
          analyticsCache.current.clear();
          await Promise.all([
            loadPricesForEditor(selectedPriceCatId),
            onRefreshPublicData(),
          ]);
          if (selectedCount === row.originalCount) {
            const remaining = priceDrafts
              .filter((_, i) => i !== idx && _.originalCount !== undefined)
              .map((r) => r.originalCount as number);
            const fallback = remaining[0] ?? 100;
            setSelectedCount(fallback);
          }
          Alert.alert('Removed', `${displayLabel} Count has been removed from live prices.`);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404 && err.code !== 'COUNT_NOT_FOUND') {
            Alert.alert(
              'Backend Update Needed',
              'Deploy the latest backend changes to Vercel to enable removing saved counts from the live server.'
            );
          } else {
            Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to remove count');
          }
        } finally {
          setBusy(false);
        }
      }
    );
  };

  const resetBuyerForm = () => {
    setEditingBuyerId(null);
    setBuyerForm((prev) => ({
      ...prev,
      name: '',
      phone: '',
      whatsappNumber: '',
      address: '',
      note: '',
    }));
  };

  const handleStartEditBuyer = (buyer: BuyerItem) => {
    const catId =
      typeof buyer.categoryId === 'string' ? buyer.categoryId : buyer.categoryId?._id ?? '';
    setEditingBuyerId(buyer._id);
    setBuyerForm({
      categoryId: catId || categories[0]?._id || '',
      name: buyer.name,
      phone: buyer.phone,
      whatsappNumber: buyer.whatsappNumber,
      address: buyer.address,
      note: buyer.note || '',
    });
  };

  const handleSaveBuyer = async () => {
    if (!buyerForm.name.trim() || !buyerForm.phone.trim() || !buyerForm.address.trim()) {
      Alert.alert('Validation', 'Name, phone, and address are required');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...buyerForm,
        whatsappNumber: buyerForm.whatsappNumber.trim() || buyerForm.phone.trim(),
      };
      if (editingBuyerId) {
        await apiClient.patch(`/admin/buyers/${editingBuyerId}`, payload);
      } else {
        await apiClient.post('/admin/buyers', payload);
      }
      resetBuyerForm();
      await Promise.all([loadBuyers(editingBuyerId ? buyersPage : 1), onRefreshPublicData()]);
      Alert.alert(editingBuyerId ? 'Updated' : 'Added', editingBuyerId ? 'Buyer updated successfully.' : 'Buyer added successfully.');
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save buyer');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBuyerActive = async (buyer: BuyerItem) => {
    setBusy(true);
    try {
      await apiClient.patch(`/admin/buyers/${buyer._id}`, { isActive: !buyer.isActive });
      await Promise.all([loadBuyers(buyersPage), onRefreshPublicData()]);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to update buyer status');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBuyer = (buyer: BuyerItem) => {
    confirmAction('Delete Buyer', `Remove "${buyer.name}" from the buyer directory?`, async () => {
      setBusy(true);
      try {
        await apiClient.delete(`/admin/buyers/${buyer._id}`);
        if (editingBuyerId === buyer._id) resetBuyerForm();
        await Promise.all([loadBuyers(buyersPage), onRefreshPublicData()]);
      } catch (err) {
        Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to delete buyer');
      } finally {
        setBusy(false);
      }
    });
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCatForm({ slug: '', nameEn: '', nameTe: '', nameKn: '', type: 'buyers' });
  };

  const handleStartEditCategory = (cat: CategoryItem) => {
    setEditingCategoryId(cat._id);
    setCatForm({
      slug: cat.slug,
      nameEn: cat.name.en || '',
      nameTe: cat.name.te || '',
      nameKn: cat.name.kn || '',
      type: cat.type,
    });
  };

  const handleSaveCategory = async () => {
    if (!catForm.slug.trim() || !catForm.nameEn.trim()) {
      Alert.alert('Validation', 'Slug and English name are required');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        slug: catForm.slug.trim().toLowerCase(),
        type: catForm.type,
        name: {
          en: catForm.nameEn.trim(),
          ...(catForm.nameTe.trim() ? { te: catForm.nameTe.trim() } : {}),
          ...(catForm.nameKn.trim() ? { kn: catForm.nameKn.trim() } : {}),
        },
      };
      if (editingCategoryId) {
        await apiClient.patch(`/admin/categories/${editingCategoryId}`, payload);
      } else {
        await apiClient.post('/admin/categories', {
          ...payload,
          sortOrder: adminCategories.length + 1,
        });
      }
      resetCategoryForm();
      await Promise.all([loadSettings(editingCategoryId ? catPage : 1), onRefreshPublicData()]);
      Alert.alert(
        editingCategoryId ? 'Updated' : 'Added',
        editingCategoryId ? 'Category updated.' : 'Category added to mobile menu.'
      );
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to save category');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategoryActive = async (cat: CategoryItem) => {
    setBusy(true);
    try {
      await apiClient.patch(`/admin/categories/${cat._id}`, { isActive: !cat.isActive });
      await Promise.all([loadSettings(catPage), onRefreshPublicData()]);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to update category');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = (cat: CategoryItem) => {
    confirmAction('Delete Category', `Delete menu category "${cat.name.en}"?`, async () => {
      setBusy(true);
      try {
        await apiClient.delete(`/admin/categories/${cat._id}`);
        if (editingCategoryId === cat._id) resetCategoryForm();
        await Promise.all([loadSettings(catPage), onRefreshPublicData()]);
      } catch (err) {
        Alert.alert('Error', err instanceof ApiError ? err.message : 'Failed to delete category');
      } finally {
        setBusy(false);
      }
    });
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

  const handleChangePassword = async () => {
    setPwError('');
    if (!pwForm.currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (pwForm.newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('New password and confirm password do not match.');
      return;
    }
    if (pwForm.newPassword === pwForm.currentPassword) {
      setPwError('New password must be different from your current password.');
      return;
    }

    setPwBusy(true);
    try {
      const res = await apiClient.put<{
        data: { user: AuthUser; accessToken: string; refreshToken: string };
      }>('/admin/settings/password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      if (onAuthTokensUpdated && res.data?.accessToken) {
        await onAuthTokensUpdated(res.data);
      }
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwShowCurrent(false);
      setPwShowNew(false);
      setPwShowConfirm(false);
      Alert.alert(
        'Password Updated',
        'Admin password changed successfully. Other active sessions have been signed out.'
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && err.code !== 'USER_NOT_FOUND') {
        setPwError(
          'Deploy the latest backend changes to Vercel to enable changing the admin password on the live server.'
        );
      } else {
        setPwError(err instanceof ApiError ? err.message : 'Failed to change password.');
      }
    } finally {
      setPwBusy(false);
    }
  };

  const inputProps = {
    placeholderTextColor: '#64748B',
    selectionColor: COLORS.accent,
    cursorColor: COLORS.accent,
    underlineColorAndroid: 'transparent' as const,
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabOuter}>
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
      </View>

      {busy && <ActivityIndicator color={COLORS.accent} style={{ marginBottom: 6 }} />}

      <ScrollView contentContainerStyle={styles.scrollOuter}>
        <TransitionView triggerKey={tab} style={styles.inner}>
          {tab === 'analytics' && (
            <View style={{ gap: 14 }}>
              <CountAnalyticsSection
                analytics={analyticsPayload}
                activeRange={analyticsRange}
                selectedCount={selectedCount}
                categoryId={selectedPriceCatId}
                isAdmin
                loading={busy}
                onSelectRange={(nextRange, startDate, endDate) => {
                  setAnalyticsRange(nextRange);
                  loadAnalytics(auditPage, 1, { range: nextRange, startDate, endDate });
                }}
                onSelectCount={(count) => {
                  setSelectedCount(count);
                  loadAnalytics(auditPage, historyPage, { count });
                }}
              />

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Price Updates Log</Text>
                {historyRows.length === 0 ? (
                  <Text style={styles.muted}>No updates recorded for this range.</Text>
                ) : (
                  historyRows.map((row) => (
                    <View key={row._id} style={styles.listRow}>
                      <Text style={styles.listTitle}>
                        {formatDateDMY(row.date)} ·{' '}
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
                    <FadeInView delay={0} style={styles.kpiCard}>
                      <Text style={styles.kpiNum}>{summary.sellButtonClicks}</Text>
                      <Text style={styles.kpiLabel}>Sell Clicks (10d)</Text>
                    </FadeInView>
                    <FadeInView delay={40} style={styles.kpiCard}>
                      <Text style={styles.kpiNum}>{summary.callClicks}</Text>
                      <Text style={styles.kpiLabel}>Call Clicks</Text>
                    </FadeInView>
                    <FadeInView delay={80} style={styles.kpiCard}>
                      <Text style={styles.kpiNum}>{summary.whatsappClicks}</Text>
                      <Text style={styles.kpiLabel}>WhatsApp Clicks</Text>
                    </FadeInView>
                    <FadeInView delay={120} style={styles.kpiCard}>
                      <Text style={styles.kpiNum}>{summary.activeBuyers}</Text>
                      <Text style={styles.kpiLabel}>Active Buyers</Text>
                    </FadeInView>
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
                <Text style={styles.sectionTitle}>Audit Logs</Text>
                {auditLogs.map((log) => (
                  <View key={log._id} style={styles.auditRow}>
                    <Text style={styles.listTitle}>{log.summary}</Text>
                    <Text style={styles.muted}>
                      {log.entityType} · {formatTimestampDMY(log.createdAt)}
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
              <Text style={styles.helperText}>
                Edit prices, add a new count, or tap the trash icon to remove a count from live rates.
              </Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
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
                </View>
              </ScrollView>

              {/* Backdate / Price Date Picker */}
              <View style={styles.datePickerBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.fieldLabel}>Price Date (DD-MM-YYYY)</Text>
                    <TextInput
                      {...inputProps}
                      style={styles.input}
                      value={priceDate}
                      placeholder="DD-MM-YYYY"
                      onChangeText={setPriceDate}
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.pill, { marginTop: 18 }]}
                    onPress={() => setPriceDate(todayDMY())}
                  >
                    <Text style={styles.pillText}>Today</Text>
                  </TouchableOpacity>
                </View>
                {(() => {
                  const parsedIso = parseDMYToIso(priceDate);
                  const todayIso = new Date().toISOString().slice(0, 10);
                  if (parsedIso && parsedIso < todayIso) {
                    return (
                      <Text style={styles.backdateNote}>
                        Backdate mode: updates {formatDateDMY(parsedIso)} history only (today's live rates stay unchanged).
                      </Text>
                    );
                  }
                  return null;
                })()}
              </View>

              {/* One-Tap Bulk Price Adjust */}
              <View style={styles.bulkBar}>
                <Text style={styles.bulkLabel}>Quick Adjust All</Text>
                <View style={styles.bulkBtnRow}>
                  {[-10, -5, 5, 10].map((delta) => {
                    const isPos = delta > 0;
                    return (
                      <TouchableOpacity
                        key={delta}
                        onPress={() => handleBulkAdjustPrices(delta)}
                        style={[
                          styles.bulkChip,
                          isPos ? styles.bulkChipUp : styles.bulkChipDown,
                        ]}
                      >
                        <Text
                          style={[
                            styles.bulkChipText,
                            { color: isPos ? COLORS.success : COLORS.danger },
                          ]}
                        >
                          {isPos ? `+${formatINR(delta)}` : `-${formatINR(Math.abs(delta))}`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity onPress={handleResetPriceDrafts} style={styles.bulkChipReset}>
                    <Ionicons name="refresh" size={14} color={COLORS.textSecondary} />
                    <Text style={styles.bulkChipResetText}>Reset</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.priceColHeader}>
                <Text style={[styles.colHeaderText, { flex: 0.9, minWidth: 0 }]}>Count</Text>
                <Text style={[styles.colHeaderText, { flex: 1.1, minWidth: 0 }]}>Price (₹/kg)</Text>
                <Text style={[styles.colHeaderText, { width: 38, textAlign: 'center', flexShrink: 0 }]}>Del</Text>
              </View>

              {priceDrafts.map((row, idx) => (
                <View key={row.originalCount !== undefined ? `saved-${row.originalCount}` : `new-${idx}`} style={styles.priceInputRow}>
                  <TextInput
                    {...inputProps}
                    style={[styles.input, styles.priceCellInput, { flex: 0.9 }]}
                    value={row.count}
                    keyboardType="default"
                    placeholder="100 / 20-30"
                    onChangeText={(val) =>
                      setPriceDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, count: val } : r))
                      )
                    }
                  />
                  <TextInput
                    {...inputProps}
                    style={[styles.input, styles.priceCellInput, { flex: 1.1 }]}
                    value={row.price}
                    keyboardType="numeric"
                    placeholder="₹/kg"
                    onChangeText={(val) =>
                      setPriceDrafts((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, price: val } : r))
                      )
                    }
                  />
                  <TouchableOpacity
                    style={styles.removeBtn}
                    onPress={() => handleRemoveCount(row, idx)}
                    accessibilityLabel={`Remove count ${row.count}`}
                  >
                    <Ionicons name="trash-outline" size={17} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              ))}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => setPriceDrafts((prev) => [...prev, { count: '', price: '' }])}
                >
                  <Ionicons name="add-circle-outline" size={17} color={COLORS.primaryDark} />
                  <Text style={styles.secondaryBtnText}>Add Count</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1.4, marginTop: 0 }]}
                  onPress={handleSavePrices}
                >
                  <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Save All Prices</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {tab === 'buyers' && (
            <View style={{ gap: 14 }}>
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.sectionTitle}>
                    {editingBuyerId ? 'Edit Buyer' : 'Add New Buyer'}
                  </Text>
                  {editingBuyerId ? (
                    <TouchableOpacity onPress={resetBuyerForm} style={styles.cancelLinkBtn}>
                      <Text style={styles.cancelLinkText}>Cancel</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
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
                  </View>
                </ScrollView>

                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Buyer Name"
                  value={buyerForm.name}
                  onChangeText={(v) => setBuyerForm((p) => ({ ...p, name: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Phone (+91...)"
                  value={buyerForm.phone}
                  onChangeText={(v) => setBuyerForm((p) => ({ ...p, phone: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="WhatsApp Number (digits, e.g. 9198...)"
                  value={buyerForm.whatsappNumber}
                  onChangeText={(v) => setBuyerForm((p) => ({ ...p, whatsappNumber: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Buyer Address"
                  value={buyerForm.address}
                  onChangeText={(v) => setBuyerForm((p) => ({ ...p, address: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Optional Note"
                  value={buyerForm.note}
                  onChangeText={(v) => setBuyerForm((p) => ({ ...p, note: v }))}
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveBuyer}>
                  <Ionicons
                    name={editingBuyerId ? 'checkmark-circle-outline' : 'add-circle-outline'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryBtnText}>
                    {editingBuyerId ? 'Update Buyer' : 'Add Buyer'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Buyers</Text>
                {buyers.map((b) => (
                  <View key={b._id} style={styles.auditRow}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.listTitle, !b.isActive && { color: COLORS.textMuted }]}>
                        {b.name}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => handleToggleBuyerActive(b)}
                          style={[
                            styles.statusPill,
                            b.isActive ? styles.statusPillOn : styles.statusPillOff,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              { color: b.isActive ? COLORS.success : COLORS.textMuted },
                            ]}
                          >
                            {b.isActive ? 'Active' : 'Hidden'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.editBtnSmall}
                          onPress={() => handleStartEditBuyer(b)}
                          accessibilityLabel={`Edit ${b.name}`}
                        >
                          <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.removeBtnSmall}
                          onPress={() => handleDeleteBuyer(b)}
                          accessibilityLabel={`Delete ${b.name}`}
                        >
                          <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                        </TouchableOpacity>
                      </View>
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
            <View style={{ gap: 14 }}>
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.sectionTitle}>
                    {editingCategoryId ? 'Edit Menu Category' : 'Menu Categories'}
                  </Text>
                  {editingCategoryId ? (
                    <TouchableOpacity onPress={resetCategoryForm} style={styles.cancelLinkBtn}>
                      <Text style={styles.cancelLinkText}>Cancel</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Slug (e.g. crab-buyers)"
                  value={catForm.slug}
                  autoCapitalize="none"
                  onChangeText={(v) => setCatForm((p) => ({ ...p, slug: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="English Title"
                  value={catForm.nameEn}
                  onChangeText={(v) => setCatForm((p) => ({ ...p, nameEn: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Telugu Title (optional)"
                  value={catForm.nameTe}
                  onChangeText={(v) => setCatForm((p) => ({ ...p, nameTe: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Kannada Title (optional)"
                  value={catForm.nameKn}
                  onChangeText={(v) => setCatForm((p) => ({ ...p, nameKn: v }))}
                />
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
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
                <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveCategory}>
                  <Ionicons
                    name={editingCategoryId ? 'checkmark-circle-outline' : 'add-circle-outline'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryBtnText}>
                    {editingCategoryId ? 'Update Menu Category' : 'Add Menu Category'}
                  </Text>
                </TouchableOpacity>

                <View style={{ marginTop: 8 }}>
                  {adminCategories.map((c) => (
                    <View key={c._id} style={styles.listRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.listTitle, !c.isActive && { color: COLORS.textMuted }]}>
                          {c.name.en}
                        </Text>
                        <Text style={styles.muted}>{c.type}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => handleToggleCategoryActive(c)}
                          style={[
                            styles.statusPill,
                            c.isActive ? styles.statusPillOn : styles.statusPillOff,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              { color: c.isActive ? COLORS.success : COLORS.textMuted },
                            ]}
                          >
                            {c.isActive ? 'Active' : 'Hidden'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.editBtnSmall}
                          onPress={() => handleStartEditCategory(c)}
                          accessibilityLabel={`Edit ${c.name.en}`}
                        >
                          <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.removeBtnSmall}
                          onPress={() => handleDeleteCategory(c)}
                          accessibilityLabel={`Delete ${c.name.en}`}
                        >
                          <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                        </TouchableOpacity>
                      </View>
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
                  {...inputProps}
                  style={styles.input}
                  placeholder="Primary WhatsApp (e.g. 919845011223)"
                  value={waForm.number}
                  onChangeText={(v) => setWaForm((p) => ({ ...p, number: v }))}
                />
                <TextInput
                  {...inputProps}
                  style={styles.input}
                  placeholder="Pre-filled message"
                  value={waForm.defaultMessage}
                  onChangeText={(v) => setWaForm((p) => ({ ...p, defaultMessage: v }))}
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveWhatsapp}>
                  <Text style={styles.primaryBtnText}>Save WhatsApp Settings</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <View style={styles.cardIconBadge}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Change Admin Password</Text>
                    <Text style={styles.helperText}>
                      Minimum 8 characters. Other signed-in devices will be logged out.
                    </Text>
                  </View>
                </View>

                {pwError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                    <Text style={styles.errorText}>{pwError}</Text>
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Current Password</Text>
                  <View style={styles.passwordWrap}>
                    <Ionicons name="lock-closed-outline" size={17} color={COLORS.textMuted} />
                    <TextInput
                      {...inputProps}
                      style={styles.passwordInput}
                      placeholder="Enter current password"
                      value={pwForm.currentPassword}
                      secureTextEntry={!pwShowCurrent}
                      autoCapitalize="none"
                      autoCorrect={false}
                      onChangeText={(v) => setPwForm((p) => ({ ...p, currentPassword: v }))}
                    />
                    <TouchableOpacity onPress={() => setPwShowCurrent((prev) => !prev)} style={styles.eyeBtn}>
                      <Ionicons
                        name={pwShowCurrent ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>New Password</Text>
                  <View style={styles.passwordWrap}>
                    <Ionicons name="key-outline" size={17} color={COLORS.textMuted} />
                    <TextInput
                      {...inputProps}
                      style={styles.passwordInput}
                      placeholder="At least 8 characters"
                      value={pwForm.newPassword}
                      secureTextEntry={!pwShowNew}
                      autoCapitalize="none"
                      autoCorrect={false}
                      onChangeText={(v) => setPwForm((p) => ({ ...p, newPassword: v }))}
                    />
                    <TouchableOpacity onPress={() => setPwShowNew((prev) => !prev)} style={styles.eyeBtn}>
                      <Ionicons
                        name={pwShowNew ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Confirm New Password</Text>
                  <View style={styles.passwordWrap}>
                    <Ionicons name="shield-checkmark-outline" size={17} color={COLORS.textMuted} />
                    <TextInput
                      {...inputProps}
                      style={styles.passwordInput}
                      placeholder="Re-enter new password"
                      value={pwForm.confirmPassword}
                      secureTextEntry={!pwShowConfirm}
                      autoCapitalize="none"
                      autoCorrect={false}
                      onChangeText={(v) => setPwForm((p) => ({ ...p, confirmPassword: v }))}
                    />
                    <TouchableOpacity onPress={() => setPwShowConfirm((prev) => !prev)} style={styles.eyeBtn}>
                      <Ionicons
                        name={pwShowConfirm ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, pwBusy && { opacity: 0.7 }]}
                  onPress={handleChangePassword}
                  disabled={pwBusy}
                >
                  {pwBusy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="shield-checkmark-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>Update Password</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </TransitionView>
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
  tabOuter: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 6,
  },
  tabRow: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 11, fontFamily: FONTS.bold, color: COLORS.textMuted, letterSpacing: 0.45 },
  tabTextActive: { color: '#FFFFFF', fontFamily: FONTS.extraBold },
  scrollOuter: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 40,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    gap: 14,
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.card,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW,
  },
  kpiNum: { fontSize: 25, fontFamily: FONTS.extraBold, color: COLORS.primary },
  kpiLabel: { fontSize: 12, fontFamily: FONTS.semiBold, color: COLORS.textMuted, marginTop: 2 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...SHADOW,
  },
  sectionTitle: { fontSize: 16.5, fontFamily: FONTS.extraBold, color: COLORS.text, letterSpacing: -0.2 },
  helperText: { fontSize: 12.5, fontFamily: FONTS.medium, color: COLORS.textMuted, marginTop: -4 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  auditRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.divider, gap: 2 },
  listTitle: { fontSize: 13.5, fontWeight: '600', color: COLORS.text, flex: 1 },
  muted: { fontSize: 12, color: COLORS.textMuted },
  badge: {
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
    color: COLORS.primaryDark,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  pillTextActive: { color: '#FFFFFF' },
  priceColHeader: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  colHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  priceInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center', width: '100%' },
  priceCellInput: { minWidth: 0 },
  removeBtn: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: 10,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnSmall: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minWidth: 0,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.text,
    backgroundColor: '#FFFFFF',
  },
  primaryBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontFamily: FONTS.bold, fontSize: 14 },
  secondaryBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.goldSoft,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: COLORS.primaryDark, fontFamily: FONTS.bold, fontSize: 14 },
  pageBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pageBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: { gap: 5 },
  fieldLabel: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    backgroundColor: '#FFFFFF',
    minHeight: 44,
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontFamily: FONTS.medium,
    color: COLORS.text,
    paddingVertical: 9,
    backgroundColor: 'transparent',
  },
  eyeBtn: { padding: 4 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 12.5,
    fontFamily: FONTS.semiBold,
  },
  datePickerBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.divider,
    gap: 6,
  },
  backdateNote: {
    fontSize: 11.5,
    fontFamily: FONTS.semiBold,
    color: COLORS.warning,
  },
  bulkBar: {
    gap: 6,
  },
  bulkLabel: {
    fontSize: 11.5,
    fontFamily: FONTS.bold,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  bulkBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  bulkChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  bulkChipUp: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  bulkChipDown: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.dangerBorder,
  },
  bulkChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
  },
  bulkChipReset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.neutralBg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bulkChipResetText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  cancelLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.neutralBg,
  },
  cancelLinkText: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusPillOn: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  statusPillOff: {
    backgroundColor: COLORS.neutralBg,
    borderColor: COLORS.border,
  },
  statusPillText: {
    fontSize: 11,
    fontFamily: FONTS.bold,
  },
  editBtnSmall: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
