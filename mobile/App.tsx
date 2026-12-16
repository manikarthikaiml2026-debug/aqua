import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { apiClient, readCache, setAuthTokens, writeCache } from './src/api/client';
import { AuthModal } from './src/components/AuthModal';
import { BuyersModal } from './src/components/BuyersModal';
import { AdminSection, DrawerMenu } from './src/components/DrawerMenu';
import { TopBar } from './src/components/TopBar';
import { getLocalizedText, loadSavedLanguage, setAppLanguage } from './src/i18n';
import { AdminWorkspace } from './src/screens/AdminWorkspace';
import { FarmerWorkspace } from './src/screens/FarmerWorkspace';
import { COLORS } from './src/theme';
import {
  AnalyticsRange,
  AuthUser,
  BuyerItem,
  CategoryItem,
  PriceAnalyticsPayload,
  PriceItem,
  SupportedLanguage,
} from './src/types';

const AUTH_STORAGE_KEY = 'aquaprice:auth';

export default function App() {
  const { t } = useTranslation();
  const [booting, setBooting] = useState(true);
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryItem | null>(null);

  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('10d');
  const [selectedCounts, setSelectedCounts] = useState<number[]>([100, 90, 80]);
  const [analytics, setAnalytics] = useState<PriceAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const analyticsCache = useRef<Map<string, PriceAnalyticsPayload>>(new Map());

  const [buyers, setBuyers] = useState<BuyerItem[]>([]);
  const [defaultWhatsapp, setDefaultWhatsapp] = useState<{
    number?: string;
    defaultMessage?: string;
  } | null>(null);

  const [offlineMode, setOfflineMode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminSection>('analytics');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [sellCount, setSellCount] = useState<number | undefined>(undefined);

  const fetchAnalyticsForRange = useCallback(
    async (
      catId: string,
      range: AnalyticsRange,
      counts: number[],
      startDate?: string,
      endDate?: string,
      bypassCache = false
    ) => {
      const cacheKey = `${catId}:${range}:${counts.join(',')}:${startDate || ''}:${endDate || ''}`;
      if (!bypassCache && analyticsCache.current.has(cacheKey)) {
        setAnalytics(analyticsCache.current.get(cacheKey)!);
        return;
      }

      setAnalyticsLoading(true);
      try {
        const params = new URLSearchParams({
          categoryId: catId,
          range,
          counts: counts.join(','),
        });
        if (range === 'date' && startDate) {
          params.set('date', startDate);
        } else if (range === 'custom' && startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        }
        const res = await apiClient.get<{ data: PriceAnalyticsPayload }>(
          `/prices/analytics?${params.toString()}`
        );
        analyticsCache.current.set(cacheKey, res.data);
        setAnalytics(res.data);
        if (range === '10d') {
          await writeCache(`analytics10d:${catId}`, res.data);
        }
      } catch {
        if (range === '10d') {
          const cached = await readCache<PriceAnalyticsPayload>(`analytics10d:${catId}`);
          if (cached) setAnalytics(cached);
        }
      } finally {
        setAnalyticsLoading(false);
      }
    },
    []
  );

  const fetchCategoryData = useCallback(
    async (category: CategoryItem | null, counts: number[], forceRefresh = false) => {
      try {
        const catId = category?._id;
        if (forceRefresh) analyticsCache.current.clear();

        const [priceRes, buyersRes] = await Promise.all([
          catId && category?.type === 'price_list'
            ? apiClient.get<{ data: { items: PriceItem[]; updatedAt: string | null } }>(
                `/prices?categoryId=${catId}`
              )
            : Promise.resolve(null),
          apiClient.get<{
            data: {
              buyers: BuyerItem[];
              defaultWhatsapp: { number?: string; defaultMessage?: string } | null;
            };
          }>(catId ? `/buyers?categoryId=${catId}` : '/buyers'),
        ]);

        if (priceRes && catId) {
          setPrices(priceRes.data.items);
          setUpdatedAt(priceRes.data.updatedAt);
          await writeCache(`prices:${catId}`, priceRes.data);
          const customRangeCounts = priceRes.data.items
            .filter((p) => p.countLabel?.includes('-') || p.count === 30)
            .map((p) => p.count);
          const effectiveCounts = Array.from(new Set([...counts, ...customRangeCounts])).sort(
            (a, b) => b - a
          );
          if (effectiveCounts.join(',') !== counts.join(',')) {
            setSelectedCounts(effectiveCounts);
          }
          // Default 10-day analytics ONLY on initial load (other ranges lazy-loaded on click)
          await fetchAnalyticsForRange(
            catId,
            '10d',
            effectiveCounts,
            undefined,
            undefined,
            forceRefresh
          );
          setAnalyticsRange('10d');
        }
        setBuyers(buyersRes.data.buyers);
        setDefaultWhatsapp(buyersRes.data.defaultWhatsapp);
        await writeCache(`buyers:${catId || 'all'}`, buyersRes.data);
        setOfflineMode(false);
      } catch {
        setOfflineMode(true);
        const catId = category?._id;
        if (catId) {
          const cachedPrices = await readCache<{ items: PriceItem[]; updatedAt: string | null }>(
            `prices:${catId}`
          );
          if (cachedPrices) {
            setPrices(cachedPrices.items);
            setUpdatedAt(cachedPrices.updatedAt);
          }
          const cachedAnalytics = await readCache<PriceAnalyticsPayload>(`analytics10d:${catId}`);
          if (cachedAnalytics) setAnalytics(cachedAnalytics);
        }
        const cachedBuyers = await readCache<{
          buyers: BuyerItem[];
          defaultWhatsapp: { number?: string; defaultMessage?: string } | null;
        }>(`buyers:${catId || 'all'}`);
        if (cachedBuyers) {
          setBuyers(cachedBuyers.buyers);
          setDefaultWhatsapp(cachedBuyers.defaultWhatsapp);
        }
      }
    },
    [fetchAnalyticsForRange]
  );

  const loadCategoriesAndData = useCallback(
    async (forceRefresh = false) => {
      try {
        const catRes = await apiClient.get<{ data: CategoryItem[] }>('/categories');
        setCategories(catRes.data);
        await writeCache('categories', catRes.data);
        const nextActive =
          (activeCategory && catRes.data.find((c) => c._id === activeCategory._id)) ||
          catRes.data[0] ||
          null;
        setActiveCategory(nextActive);
        await fetchCategoryData(nextActive, selectedCounts, forceRefresh);
      } catch {
        const cachedCats = await readCache<CategoryItem[]>('categories');
        if (cachedCats && cachedCats.length > 0) {
          setCategories(cachedCats);
          const nextActive = cachedCats[0];
          setActiveCategory(nextActive);
          await fetchCategoryData(nextActive, selectedCounts, false);
        }
        setOfflineMode(true);
      }
    },
    [activeCategory, fetchCategoryData, selectedCounts]
  );

  useEffect(() => {
    async function bootstrap() {
      const savedLang = await loadSavedLanguage();
      setLanguage(savedLang);

      try {
        const rawAuth = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        if (rawAuth) {
          const parsed = JSON.parse(rawAuth) as {
            user: AuthUser;
            accessToken: string;
            refreshToken: string;
          };
          setAuthTokens(parsed.accessToken, parsed.refreshToken);
          setUser(parsed.user);
        }
      } catch {
        // Ignore corrupt saved session
      }

      await loadCategoriesAndData();
      setBooting(false);
    }

    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectLanguage = async (lang: SupportedLanguage) => {
    setLanguage(lang);
    await setAppLanguage(lang);
  };

  const handleSelectCategory = async (cat: CategoryItem) => {
    setActiveCategory(cat);
    await fetchCategoryData(cat, selectedCounts);
  };

  const handleSelectAnalyticsRange = async (
    range: AnalyticsRange,
    startDate?: string,
    endDate?: string
  ) => {
    setAnalyticsRange(range);
    if (activeCategory?._id) {
      await fetchAnalyticsForRange(activeCategory._id, range, selectedCounts, startDate, endDate);
    }
  };

  const handleToggleCount = async (count: number) => {
    const exists = selectedCounts.includes(count);
    let next = exists
      ? selectedCounts.filter((c) => c !== count)
      : [...selectedCounts, count];
    if (next.length === 0) next = [count];
    next.sort((a, b) => b - a);
    setSelectedCounts(next);
    if (activeCategory?._id) {
      await fetchAnalyticsForRange(
        activeCategory._id,
        analyticsRange,
        next,
        analytics?.meta.startDate,
        analytics?.meta.endDate
      );
    }
  };

  const handleOpenSellModal = (count?: number) => {
    setSellCount(count);
    setSellModalOpen(true);
    apiClient
      .post('/events/sell', {
        actionType: 'sell_open',
        categoryId: activeCategory?._id,
        count,
      })
      .catch(() => {});
  };

  const handleAuthSuccess = async (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => {
    setAuthTokens(payload.accessToken, payload.refreshToken);
    setUser(payload.user);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  };

  const handleLogout = async () => {
    await apiClient.post('/auth/logout').catch(() => {});
    setAuthTokens(null, null);
    setUser(null);
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  };

  const headerTitle =
    user?.role === 'admin'
      ? t('adminDashboard')
      : activeCategory
        ? getLocalizedText(activeCategory.name, language)
        : t('liveRates');

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <TopBar
          title={headerTitle}
          language={language}
          onSelectLanguage={handleSelectLanguage}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenAuth={() => setAuthModalOpen(true)}
          user={user}
        />

        {booting ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : user?.role === 'admin' ? (
          <AdminWorkspace
            categories={categories}
            activeTab={adminTab}
            onChangeTab={setAdminTab}
            onRefreshPublicData={() => loadCategoriesAndData(true)}
          />
        ) : (
          <FarmerWorkspace
            activeCategory={activeCategory}
            language={language}
            prices={prices}
            updatedAt={updatedAt}
            analytics={analytics}
            analyticsRange={analyticsRange}
            analyticsLoading={analyticsLoading}
            selectedCounts={selectedCounts}
            onSelectAnalyticsRange={handleSelectAnalyticsRange}
            onToggleCount={handleToggleCount}
            buyers={buyers}
            offlineMode={offlineMode}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadCategoriesAndData(true);
              setRefreshing(false);
            }}
            onOpenSellModal={handleOpenSellModal}
          />
        )}

        <DrawerMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          categories={categories}
          selectedCategoryId={activeCategory?._id ?? null}
          onSelectCategory={handleSelectCategory}
          language={language}
          user={user}
          activeAdminSection={adminTab}
          onSelectAdminSection={(section) => setAdminTab(section)}
          onOpenAuth={() => setAuthModalOpen(true)}
        />

        <BuyersModal
          visible={sellModalOpen}
          onClose={() => setSellModalOpen(false)}
          buyers={buyers}
          categoryId={activeCategory?._id}
          categoryLabel={
            activeCategory ? getLocalizedText(activeCategory.name, language) : 'Prawns'
          }
          selectedCount={sellCount}
          selectedCountLabel={
            sellCount !== undefined
              ? prices.find((p) => p.count === sellCount)?.countLabel ??
                (sellCount === 30 ? '20-30' : String(sellCount))
              : undefined
          }
          defaultWhatsapp={defaultWhatsapp}
        />

        <AuthModal
          visible={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          user={user}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
