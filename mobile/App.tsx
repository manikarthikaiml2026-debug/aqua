import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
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
  AuthUser,
  BuyerItem,
  CategoryItem,
  PriceItem,
  StateItem,
  SupportedLanguage,
  TrendSeries,
  WeatherData,
} from './src/types';

const AUTH_STORAGE_KEY = 'aquaprice:auth';
const STATE_STORAGE_KEY = 'aquaprice:state';

const DEFAULT_STATES: StateItem[] = [
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'TG', name: 'Telangana' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'KL', name: 'Kerala' },
  { code: 'OD', name: 'Odisha' },
];

export default function App() {
  const { t } = useTranslation();
  const [booting, setBooting] = useState(true);
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [states, setStates] = useState<StateItem[]>(DEFAULT_STATES);
  const [selectedStateCode, setSelectedStateCode] = useState<string>('AP');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<CategoryItem | null>(null);

  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [selectedTrendCounts, setSelectedTrendCounts] = useState<number[]>([100, 90, 80]);
  const [trendSeries, setTrendSeries] = useState<TrendSeries[]>([]);
  const [buyers, setBuyers] = useState<BuyerItem[]>([]);
  const [defaultWhatsapp, setDefaultWhatsapp] = useState<{
    number?: string;
    defaultMessage?: string;
  } | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);

  const [offlineMode, setOfflineMode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminSection>('analytics');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [sellCount, setSellCount] = useState<number | undefined>(undefined);

  const fetchCategoryData = useCallback(
    async (category: CategoryItem | null, trendCounts: number[], stateCode: string) => {
      try {
        const catId = category?._id;
        const [priceRes, trendRes, buyersRes, weatherRes] = await Promise.all([
          catId && category?.type === 'price_list'
            ? apiClient.get<{ data: { items: PriceItem[]; updatedAt: string | null } }>(
                `/prices?categoryId=${catId}&region=${stateCode}`
              )
            : Promise.resolve(null),
          catId && category?.type === 'price_list'
            ? apiClient.get<{ data: { series: TrendSeries[] } }>(
                `/prices/trend?categoryId=${catId}&counts=${trendCounts.join(',')}&days=10&region=${stateCode}`
              )
            : Promise.resolve(null),
          apiClient.get<{
            data: {
              buyers: BuyerItem[];
              defaultWhatsapp: { number?: string; defaultMessage?: string } | null;
            };
          }>(catId ? `/buyers?categoryId=${catId}` : '/buyers'),
          apiClient.get<{ data: WeatherData }>('/weather').catch(() => null),
        ]);

        if (priceRes) {
          setPrices(priceRes.data.items);
          setUpdatedAt(priceRes.data.updatedAt);
          await writeCache(`prices:${catId}:${stateCode}`, priceRes.data);
        }
        if (trendRes) {
          setTrendSeries(trendRes.data.series);
          await writeCache(`trend:${catId}:${stateCode}`, trendRes.data.series);
        }
        setBuyers(buyersRes.data.buyers);
        setDefaultWhatsapp(buyersRes.data.defaultWhatsapp);
        await writeCache(`buyers:${catId || 'all'}`, buyersRes.data);

        if (weatherRes) {
          setWeather(weatherRes.data);
          await writeCache('weather', weatherRes.data);
        }
        setOfflineMode(false);
      } catch {
        setOfflineMode(true);
        const catId = category?._id;
        if (catId) {
          const cachedPrices = await readCache<{ items: PriceItem[]; updatedAt: string | null }>(
            `prices:${catId}:${stateCode}`
          );
          if (cachedPrices) {
            setPrices(cachedPrices.items);
            setUpdatedAt(cachedPrices.updatedAt);
          }
          const cachedTrend = await readCache<TrendSeries[]>(`trend:${catId}:${stateCode}`);
          if (cachedTrend) setTrendSeries(cachedTrend);
        }
        const cachedBuyers = await readCache<{
          buyers: BuyerItem[];
          defaultWhatsapp: { number?: string; defaultMessage?: string } | null;
        }>(`buyers:${catId || 'all'}`);
        if (cachedBuyers) {
          setBuyers(cachedBuyers.buyers);
          setDefaultWhatsapp(cachedBuyers.defaultWhatsapp);
        }
        const cachedWeather = await readCache<WeatherData>('weather');
        if (cachedWeather) setWeather(cachedWeather);
      }
    },
    []
  );

  const loadCategoriesAndData = useCallback(
    async (stateOverride?: string) => {
      const targetState = stateOverride || selectedStateCode;
      try {
        const [statesRes, catRes] = await Promise.all([
          apiClient.get<{ data: StateItem[] }>('/states').catch(() => null),
          apiClient.get<{ data: CategoryItem[] }>('/categories'),
        ]);
        if (statesRes?.data?.length) {
          setStates(statesRes.data);
          await writeCache('states', statesRes.data);
        }
        setCategories(catRes.data);
        await writeCache('categories', catRes.data);
        const nextActive =
          (activeCategory && catRes.data.find((c) => c._id === activeCategory._id)) ||
          catRes.data[0] ||
          null;
        setActiveCategory(nextActive);
        await fetchCategoryData(nextActive, selectedTrendCounts, targetState);
      } catch {
        const [cachedStates, cachedCats] = await Promise.all([
          readCache<StateItem[]>('states'),
          readCache<CategoryItem[]>('categories'),
        ]);
        if (cachedStates?.length) setStates(cachedStates);
        if (cachedCats && cachedCats.length > 0) {
          setCategories(cachedCats);
          const nextActive = cachedCats[0];
          setActiveCategory(nextActive);
          await fetchCategoryData(nextActive, selectedTrendCounts, targetState);
        }
        setOfflineMode(true);
      }
    },
    [activeCategory, fetchCategoryData, selectedStateCode, selectedTrendCounts]
  );

  useEffect(() => {
    async function bootstrap() {
      const [savedLang, savedState] = await Promise.all([
        loadSavedLanguage(),
        AsyncStorage.getItem(STATE_STORAGE_KEY).catch(() => null),
      ]);
      setLanguage(savedLang);
      const initialState = savedState || 'AP';
      if (savedState) setSelectedStateCode(savedState);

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

      await loadCategoriesAndData(initialState);
      setBooting(false);
    }

    bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectLanguage = async (lang: SupportedLanguage) => {
    setLanguage(lang);
    await setAppLanguage(lang);
  };

  const handleSelectState = async (stateCode: string) => {
    setSelectedStateCode(stateCode);
    await AsyncStorage.setItem(STATE_STORAGE_KEY, stateCode).catch(() => {});
    await fetchCategoryData(activeCategory, selectedTrendCounts, stateCode);
  };

  const handleSelectCategory = async (cat: CategoryItem) => {
    setActiveCategory(cat);
    await fetchCategoryData(cat, selectedTrendCounts, selectedStateCode);
  };

  const handleToggleTrendCount = async (count: number) => {
    const exists = selectedTrendCounts.includes(count);
    let next = exists
      ? selectedTrendCounts.filter((c) => c !== count)
      : [...selectedTrendCounts, count];
    if (next.length === 0) next = [count];
    next.sort((a, b) => b - a);
    setSelectedTrendCounts(next);
    if (activeCategory) {
      await fetchCategoryData(activeCategory, next, selectedStateCode);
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

  const selectedState =
    states.find((s) => s.code === selectedStateCode) || {
      code: selectedStateCode,
      name: selectedStateCode,
    };

  const headerTitle =
    user?.role === 'admin'
      ? t('adminDashboard')
      : activeCategory
        ? `${getLocalizedText(activeCategory.name, language)} · ${selectedState.code}`
        : `${t('liveRates')} · ${selectedState.code}`;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <TopBar
          title={headerTitle}
          language={language}
          onSelectLanguage={handleSelectLanguage}
          states={states}
          selectedStateCode={selectedStateCode}
          onSelectState={handleSelectState}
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
            states={states}
            activeTab={adminTab}
            onChangeTab={setAdminTab}
            onRefreshPublicData={() => loadCategoriesAndData()}
          />
        ) : (
          <FarmerWorkspace
            activeCategory={activeCategory}
            selectedState={selectedState}
            language={language}
            prices={prices}
            updatedAt={updatedAt}
            trendSeries={trendSeries}
            selectedTrendCounts={selectedTrendCounts}
            onToggleTrendCount={handleToggleTrendCount}
            buyers={buyers}
            weather={weather}
            offlineMode={offlineMode}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadCategoriesAndData();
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
          categoryLabel={activeCategory ? getLocalizedText(activeCategory.name, language) : 'Prawns'}
          selectedCount={sellCount}
          defaultWhatsapp={defaultWhatsapp}
        />

        <AuthModal
          visible={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          user={user}
          language={language}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
