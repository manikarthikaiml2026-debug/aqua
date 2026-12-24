import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { apiClient, readCache, setAuthTokens, writeCache } from './src/api/client';
import { AuthModal } from './src/components/AuthModal';
import { BuyersModal } from './src/components/BuyersModal';
import { AdminSection, DrawerMenu } from './src/components/DrawerMenu';
import { AquaLoader } from './src/components/Motion';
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
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    PlayfairDisplay_700Bold,
  });
  const [booting, setBooting] = useState(true);
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryItem | null>(null);

  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('1m');
  const [selectedCount, setSelectedCount] = useState<number>(100);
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
      count: number,
      startDate?: string,
      endDate?: string,
      bypassCache = false
    ) => {
      const cacheKey = `${catId}:${range}:${count}:${startDate || ''}:${endDate || ''}`;
      if (!bypassCache && analyticsCache.current.has(cacheKey)) {
        setAnalytics(analyticsCache.current.get(cacheKey)!);
        return;
      }

      setAnalyticsLoading(true);
      try {
        const params = new URLSearchParams({
          categoryId: catId,
          range,
          counts: String(count),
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
        if (range === '1m') {
          await writeCache(`analytics1m:${catId}`, res.data);
        }
      } catch {
        if (range === '1m') {
          const cached = await readCache<PriceAnalyticsPayload>(`analytics1m:${catId}`);
          if (cached) setAnalytics(cached);
        }
      } finally {
        setAnalyticsLoading(false);
      }
    },
    []
  );

  const fetchCategoryData = useCallback(
    async (category: CategoryItem | null, count: number, forceRefresh = false) => {
      try {
        const catId = category?._id;
        if (forceRefresh) analyticsCache.current.clear();

        const isPriceCat = Boolean(catId && category?.type === 'price_list');
        const analyticsParams = isPriceCat
          ? new URLSearchParams({
              categoryId: catId!,
              range: '1m',
              counts: String(count),
            }).toString()
          : '';

        // Fetch prices, buyers, AND default 1-month analytics IN PARALLEL (eliminates 1 full round-trip!)
        const [priceRes, buyersRes, analyticsRes] = await Promise.all([
          isPriceCat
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
          isPriceCat
            ? apiClient
                .get<{ data: PriceAnalyticsPayload }>(`/prices/analytics?${analyticsParams}`)
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        if (priceRes && catId) {
          setPrices(priceRes.data.items);
          setUpdatedAt(priceRes.data.updatedAt);
          writeCache(`prices:${catId}`, priceRes.data).catch(() => {});

          const sortedCounts = [...priceRes.data.items]
            .map((p) => p.count)
            .sort((a, b) => b - a);
          const effectiveCount =
            sortedCounts.includes(count) ? count : sortedCounts[0] ?? count;
          if (effectiveCount !== count) {
            setSelectedCount(effectiveCount);
            await fetchAnalyticsForRange(
              catId,
              '1m',
              effectiveCount,
              undefined,
              undefined,
              forceRefresh
            );
          } else if (analyticsRes) {
            const cacheKey = `${catId}:1m:${count}::`;
            analyticsCache.current.set(cacheKey, analyticsRes.data);
            setAnalytics(analyticsRes.data);
            writeCache(`analytics1m:${catId}`, analyticsRes.data).catch(() => {});
          } else {
            const cachedAnalytics = await readCache<PriceAnalyticsPayload>(`analytics1m:${catId}`);
            if (cachedAnalytics) setAnalytics(cachedAnalytics);
          }
          setAnalyticsRange('1m');
        }
        setBuyers(buyersRes.data.buyers);
        setDefaultWhatsapp(buyersRes.data.defaultWhatsapp);
        writeCache(`buyers:${catId || 'all'}`, buyersRes.data).catch(() => {});
        setOfflineMode(false);
      } catch {
        setOfflineMode(true);
        const catId = category?._id;
        if (catId) {
          const [cachedPrices, cachedAnalytics] = await Promise.all([
            readCache<{ items: PriceItem[]; updatedAt: string | null }>(`prices:${catId}`),
            readCache<PriceAnalyticsPayload>(`analytics1m:${catId}`),
          ]);
          if (cachedPrices) {
            setPrices(cachedPrices.items);
            setUpdatedAt(cachedPrices.updatedAt);
          }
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
        await fetchCategoryData(nextActive, selectedCount, forceRefresh);
      } catch {
        const cachedCats = await readCache<CategoryItem[]>('categories');
        if (cachedCats && cachedCats.length > 0) {
          setCategories(cachedCats);
          const nextActive = cachedCats[0];
          setActiveCategory(nextActive);
          await fetchCategoryData(nextActive, selectedCount, false);
        }
        setOfflineMode(true);
      }
    },
    [activeCategory, fetchCategoryData, selectedCount]
  );

  useEffect(() => {
    async function bootstrap() {
      // Load language, saved session, and cached categories in parallel for instant startup
      const [savedLang, rawAuth, cachedCats] = await Promise.all([
        loadSavedLanguage(),
        AsyncStorage.getItem(AUTH_STORAGE_KEY).catch(() => null),
        readCache<CategoryItem[]>('categories'),
      ]);
      setLanguage(savedLang);

      if (rawAuth) {
        try {
          const parsed = JSON.parse(rawAuth) as {
            user: AuthUser;
            accessToken: string;
            refreshToken: string;
          };
          setAuthTokens(parsed.accessToken, parsed.refreshToken);
          setUser(parsed.user);
        } catch {
          // Ignore corrupt saved session
        }
      }

      // Cache-first: show cached prices instantly on return visits, then refresh live in background
      if (cachedCats && cachedCats.length > 0) {
        const firstCat = cachedCats[0];
        setCategories(cachedCats);
        setActiveCategory(firstCat);
        const [cachedPrices, cachedBuyers, cachedAnalytics] = await Promise.all([
          readCache<{ items: PriceItem[]; updatedAt: string | null }>(`prices:${firstCat._id}`),
          readCache<{
            buyers: BuyerItem[];
            defaultWhatsapp: { number?: string; defaultMessage?: string } | null;
          }>(`buyers:${firstCat._id}`),
          readCache<PriceAnalyticsPayload>(`analytics1m:${firstCat._id}`),
        ]);
        if (cachedPrices) {
          setPrices(cachedPrices.items);
          setUpdatedAt(cachedPrices.updatedAt);
        }
        if (cachedBuyers) {
          setBuyers(cachedBuyers.buyers);
          setDefaultWhatsapp(cachedBuyers.defaultWhatsapp);
        }
        if (cachedAnalytics) {
          setAnalytics(cachedAnalytics);
        }
        if (cachedPrices || cachedBuyers) {
          setBooting(false);
          loadCategoriesAndData(false).catch(() => {});
          return;
        }
      }

      // Cold first launch (no cache): keep animated AquaLoader visible until live data arrives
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
    await fetchCategoryData(cat, selectedCount);
  };

  const handleSelectAnalyticsRange = async (
    range: AnalyticsRange,
    startDate?: string,
    endDate?: string
  ) => {
    setAnalyticsRange(range);
    if (activeCategory?._id) {
      await fetchAnalyticsForRange(activeCategory._id, range, selectedCount, startDate, endDate);
    }
  };

  const handleSelectCount = async (count: number) => {
    setSelectedCount(count);
    if (activeCategory?._id) {
      await fetchAnalyticsForRange(
        activeCategory._id,
        analyticsRange,
        count,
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

        {booting || !fontsLoaded ? (
          <AquaLoader />
        ) : user?.role === 'admin' ? (
          <AdminWorkspace
            categories={categories}
            activeTab={adminTab}
            onChangeTab={setAdminTab}
            onRefreshPublicData={() => loadCategoriesAndData(true)}
            onAuthTokensUpdated={handleAuthSuccess}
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
            selectedCount={selectedCount}
            onSelectAnalyticsRange={handleSelectAnalyticsRange}
            onSelectCount={handleSelectCount}
            buyers={buyers}
            defaultWhatsapp={defaultWhatsapp}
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
