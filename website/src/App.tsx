import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient, readCache, setAuthTokens, writeCache } from './api/client';
import { AuthModal } from './components/AuthModal';
import { BuyersModal } from './components/BuyersModal';
import { DrawerMenu } from './components/DrawerMenu';
import { PrivacyPolicyView } from './components/PrivacyPolicyView';
import { TopBar } from './components/TopBar';
import { getInitialLanguage, getLocalizedText, setAppLanguage } from './i18n';
import { AdminWorkspace } from './screens/AdminWorkspace';
import { FarmerWorkspace } from './screens/FarmerWorkspace';
import {
  AdminSection,
  AnalyticsRange,
  AuthUser,
  BuyerItem,
  CategoryItem,
  PriceAnalyticsPayload,
  PriceItem,
  SupportedLanguage,
} from './types';

const AUTH_STORAGE_KEY = 'aquaprice:auth';

export default function App() {
  const { t } = useTranslation();
  const [booting, setBooting] = useState(true);
  const [language, setLanguage] = useState<SupportedLanguage>(getInitialLanguage());
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          user: AuthUser;
          accessToken: string;
          refreshToken: string;
        };
        setAuthTokens(parsed.accessToken, parsed.refreshToken);
        return parsed.user;
      }
    } catch {
      // Ignore corrupt session
    }
    return null;
  });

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
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminSection>('analytics');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [sellCount, setSellCount] = useState<number | undefined>(undefined);
  const [showPrivacy, setShowPrivacy] = useState(
    () => typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/privacy'
  );

  useEffect(() => {
    const onPopState = () => {
      setShowPrivacy(window.location.pathname.replace(/\/+$/, '') === '/privacy');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openPrivacyPage = () => {
    if (window.location.pathname !== '/privacy') {
      window.history.pushState({}, '', '/privacy');
    }
    setShowPrivacy(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closePrivacyPage = () => {
    if (window.location.pathname === '/privacy') {
      window.history.pushState({}, '', '/');
    }
    setShowPrivacy(false);
  };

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
          writeCache(`analytics10d:${catId}`, res.data);
        }
      } catch {
        if (range === '10d') {
          const cached = readCache<PriceAnalyticsPayload>(`analytics10d:${catId}`);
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
          writeCache(`prices:${catId}`, priceRes.data);
          const customRangeCounts = priceRes.data.items
            .filter((p) => p.countLabel?.includes('-') || p.count === 30)
            .map((p) => p.count);
          const effectiveCounts = Array.from(new Set([...counts, ...customRangeCounts])).sort(
            (a, b) => b - a
          );
          if (effectiveCounts.join(',') !== counts.join(',')) {
            setSelectedCounts(effectiveCounts);
          }
          // Only fetch 10-day analytics on load; other ranges are fetched on demand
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
        writeCache(`buyers:${catId || 'all'}`, buyersRes.data);
        setOfflineMode(false);
      } catch {
        setOfflineMode(true);
        const catId = category?._id;
        if (catId) {
          const cachedPrices = readCache<{ items: PriceItem[]; updatedAt: string | null }>(
            `prices:${catId}`
          );
          if (cachedPrices) {
            setPrices(cachedPrices.items);
            setUpdatedAt(cachedPrices.updatedAt);
          }
          const cachedAnalytics = readCache<PriceAnalyticsPayload>(`analytics10d:${catId}`);
          if (cachedAnalytics) setAnalytics(cachedAnalytics);
        }
        const cachedBuyers = readCache<{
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
        writeCache('categories', catRes.data);
        const nextActive =
          (activeCategory && catRes.data.find((c) => c._id === activeCategory._id)) ||
          catRes.data[0] ||
          null;
        setActiveCategory(nextActive);
        await fetchCategoryData(nextActive, selectedCounts, forceRefresh);
      } catch {
        const cachedCats = readCache<CategoryItem[]>('categories');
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
    loadCategoriesAndData().finally(() => setBooting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectLanguage = async (lang: SupportedLanguage) => {
    setLanguage(lang);
    await setAppLanguage(lang);
  };

  const handleSelectCategory = async (cat: CategoryItem) => {
    closePrivacyPage();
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

  const handleAuthSuccess = (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => {
    setAuthTokens(payload.accessToken, payload.refreshToken);
    setUser(payload.user);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  };

  const handleLogout = async () => {
    await apiClient.post('/auth/logout').catch(() => {});
    setAuthTokens(null, null);
    setUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  };

  const headerTitle =
    user?.role === 'admin'
      ? t('adminDashboard')
      : activeCategory
        ? getLocalizedText(activeCategory.name, language)
        : t('liveRates');

  return (
    <div className="app-shell">
      <TopBar
        title={headerTitle}
        language={language}
        onSelectLanguage={handleSelectLanguage}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        user={user}
      />

      <main className="main-container">
        {showPrivacy ? (
          <PrivacyPolicyView onBack={closePrivacyPage} />
        ) : booting ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
            {t('loading')}
          </div>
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
            onOpenSellModal={handleOpenSellModal}
          />
        )}
      </main>

      <footer
        style={{
          textAlign: 'center',
          padding: '12px 16px 20px',
          fontSize: 12.5,
          color: 'var(--text-muted)',
        }}
      >
        <span>© {new Date().getFullYear()} MK Aqua · </span>
        <a
          href="/privacy"
          onClick={(e) => {
            e.preventDefault();
            openPrivacyPage();
          }}
          style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
        >
          Privacy Policy
        </a>
      </footer>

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
    </div>
  );
}
