import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import {
  StateBarPoint,
  StateLineSeries,
  StatePriceBarChart,
  StatePriceLineChart,
} from '../components/AdminPriceCharts';
import { AdminSection, BuyerItem, CategoryItem, PaginatedResult, PriceItem, StateItem } from '../types';

type AnalyticsRange = '7d' | '10d' | '1m' | '1y' | 'custom';

interface AdminWorkspaceProps {
  categories: CategoryItem[];
  states: StateItem[];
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
  price: number;
  region: string;
  date: string;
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

  // Analytics & price update graphs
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
  const [selectedStateCode, setSelectedStateCode] = useState<string>(states[0]?.code ?? 'AP');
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
      }
    ) => {
      const targetRange = opts?.range ?? analyticsRange;
      const targetRegion = opts?.region ?? analyticsRegion;
      const targetCount = opts?.count ?? analyticsCount;

      if (
        targetRange === 'custom' &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(customStart) || !/^\d{4}-\d{2}-\d{2}$/.test(customEnd))
      ) {
        window.alert('Please enter dates in YYYY-MM-DD format.');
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
          analyticsParams.set('startDate', customStart);
          analyticsParams.set('endDate', customEnd);
        }

        const priceUpdateRes = await apiClient.get<{
          data: {
            meta: { startDate: string; endDate: string };
            stateBars: StateBarPoint[];
            lineSeries: StateLineSeries[];
          };
        }>(`/admin/analytics/price-updates?${analyticsParams.toString()}`);

        const histParams = new URLSearchParams({
          page: String(histPage),
          limit: '8',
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
        window.alert(err instanceof ApiError ? err.message : 'Failed to load analytics');
      } finally {
        setBusy(false);
      }
    },
    [analyticsCount, analyticsRange, analyticsRegion, customEnd, customStart, selectedPriceCatId]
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
      window.alert(err instanceof ApiError ? err.message : 'Failed to load prices');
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
      window.alert(err instanceof ApiError ? err.message : 'Failed to load buyers');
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
      setWeatherForm({
        provider: weatherRes.data.provider,
        apiUrl: weatherRes.data.apiUrl,
        maskedApiKey: weatherRes.data.maskedApiKey,
        locationName: weatherRes.data.locationName,
        defaultLat: String(weatherRes.data.defaultLat),
        defaultLon: String(weatherRes.data.defaultLon),
        apiKey: '',
      });
      setWaForm({
        number: waRes.data.number || '',
        defaultMessage: waRes.data.defaultMessage || '',
      });
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to load settings');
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
      .map((row) => ({ count: Number(row.count), price: Number(row.price) }))
      .filter((r) => Number.isFinite(r.count) && r.count > 0 && Number.isFinite(r.price) && r.price >= 0);

    if (parsed.length === 0) {
      window.alert('Enter at least one valid count and price.');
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
      window.alert(`Prices updated for ${selectedStateCode} & 10-day history recorded.`);
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to save prices');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBuyer = async () => {
    if (!buyerForm.name.trim() || !buyerForm.phone.trim() || !buyerForm.address.trim()) {
      window.alert('Name, phone, and address are required.');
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
      window.alert('Buyer added successfully.');
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to add buyer');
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
      window.alert(err instanceof ApiError ? err.message : 'Failed to delete buyer');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async () => {
    if (!catForm.slug.trim() || !catForm.nameEn.trim()) {
      window.alert('Slug and English title are required.');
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
      window.alert('Category added to navigation menu.');
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to add category');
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
      window.alert('Weather API settings updated.');
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to save weather API');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWhatsapp = async () => {
    setBusy(true);
    try {
      await apiClient.put('/admin/settings/whatsapp', waForm);
      await onRefreshPublicData();
      window.alert('Primary WhatsApp settings updated.');
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to save WhatsApp');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="admin-tabs">
        {(['analytics', 'prices', 'buyers', 'settings'] as AdminSection[]).map((tKey) => (
          <button
            key={tKey}
            type="button"
            onClick={() => setTab(tKey)}
            className={`admin-tab ${tab === tKey ? 'active' : ''}`}
          >
            {tKey.toUpperCase()}
          </button>
        ))}
      </div>

      {busy && (
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)' }}>Syncing...</div>
      )}

      {tab === 'analytics' && (
        <div className="stack">
          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Price Update Analytics (State-Wise)</h3>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                Time Period:
              </span>
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setAnalyticsRange(opt.key);
                    if (opt.key !== 'custom') {
                      loadAnalytics(auditPage, 1, { range: opt.key });
                    }
                  }}
                  className={`pill ${analyticsRange === opt.key ? 'active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {analyticsRange === 'custom' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ width: 165 }}
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
                <input
                  className="input"
                  style={{ width: 165 }}
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => loadAnalytics(auditPage, 1, { range: 'custom' })}
                >
                  Apply Custom Range
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                State:
              </span>
              {[{ code: 'ALL', name: 'All' }, ...states].map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => {
                    setAnalyticsRegion(st.code);
                    loadAnalytics(auditPage, 1, { region: st.code });
                  }}
                  className={`pill ${analyticsRegion === st.code ? 'accent-active' : ''}`}
                >
                  {st.code}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                Count:
              </span>
              {ANALYTICS_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    setAnalyticsCount(cnt);
                    loadAnalytics(auditPage, 1, { count: cnt });
                  }}
                  className={`pill ${analyticsCount === cnt ? 'active' : ''}`}
                >
                  {cnt}c
                </button>
              ))}
            </div>
          </div>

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

          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>
              Price Updates Log ({analyticsRegion} · {analyticsCount}c)
            </h3>
            {historyRows.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No updates recorded for this range.
              </div>
            ) : (
              historyRows.map((row) => (
                <div
                  key={row._id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '8px 0',
                    borderBottom: '1px solid #f1f5f9',
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>
                    {row.date} · {row.region} · {row.count}c
                  </span>
                  <span
                    style={{
                      background: 'var(--primary-light)',
                      color: 'var(--primary-dark)',
                      padding: '2px 8px',
                      borderRadius: 8,
                      fontWeight: 700,
                    }}
                  >
                    ₹{row.price}
                  </span>
                </div>
              ))
            )}
            <PaginationBar
              page={historyPage}
              meta={historyMeta}
              onPrev={() => loadAnalytics(auditPage, historyPage - 1)}
              onNext={() => loadAnalytics(auditPage, historyPage + 1)}
            />
          </div>

          {summary && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-num">{summary.sellButtonClicks}</div>
                  <div className="kpi-label">Sell Clicks (10d)</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-num">{summary.callClicks}</div>
                  <div className="kpi-label">Call Clicks</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-num">{summary.whatsappClicks}</div>
                  <div className="kpi-label">WhatsApp Clicks</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-num">{summary.activeBuyers}</div>
                  <div className="kpi-label">Active Buyers</div>
                </div>
              </div>

              <div className="card stack">
                <h3 style={{ margin: 0, fontSize: 16 }}>Top Buyers (10 Days)</h3>
                {summary.topBuyers.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    No buyer clicks recorded yet.
                  </div>
                ) : (
                  summary.topBuyers.map((b) => (
                    <div
                      key={b.buyerId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '8px 0',
                        borderBottom: '1px solid #f1f5f9',
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{b.name}</span>
                      <span style={{ fontWeight: 700, color: 'var(--primary-dark)' }}>
                        {b.clicks} clicks
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Audit Logs (Server-Side Paged)</h3>
            {auditLogs.map((log) => (
              <div
                key={log._id}
                style={{
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                  fontSize: 13.5,
                }}
              >
                <div style={{ fontWeight: 600 }}>{log.summary}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {log.entityType} · {new Date(log.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
            <PaginationBar
              page={auditPage}
              meta={auditMeta}
              onPrev={() => loadAnalytics(auditPage - 1, historyPage)}
              onNext={() => loadAnalytics(auditPage + 1, historyPage)}
            />
          </div>
        </div>
      )}

      {tab === 'prices' && (
        <div className="card stack">
          <h3 style={{ margin: 0, fontSize: 16 }}>
            Update State-Wise Count Prices ({selectedStateCode} · INR/kg)
          </h3>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {priceCategories.map((c) => (
              <button
                key={c._id}
                type="button"
                onClick={() => setSelectedPriceCatId(c._id)}
                className={`pill ${selectedPriceCatId === c._id ? 'active' : ''}`}
              >
                {c.name.en}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {states.map((st) => (
              <button
                key={st.code}
                type="button"
                onClick={() => setSelectedStateCode(st.code)}
                className={`pill ${selectedStateCode === st.code ? 'accent-active' : ''}`}
              >
                {st.code} · {st.name}
              </button>
            ))}
          </div>

          <div className="stack" style={{ gap: 8 }}>
            {priceDrafts.map((row, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 10 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  type="number"
                  placeholder="Count"
                  value={row.count}
                  onChange={(e) =>
                    setPriceDrafts((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, count: e.target.value } : r))
                    )
                  }
                />
                <input
                  className="input"
                  style={{ flex: 1.5 }}
                  type="number"
                  placeholder="Price ₹/kg"
                  value={row.price}
                  onChange={(e) =>
                    setPriceDrafts((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, price: e.target.value } : r))
                    )
                  }
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ flex: 1 }}
              onClick={() => setPriceDrafts((prev) => [...prev, { count: '', price: '' }])}
            >
              + Add Count
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1.5 }}
              onClick={handleSavePrices}
            >
              Save All Prices
            </button>
          </div>
        </div>
      )}

      {tab === 'buyers' && (
        <div className="grid-2">
          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Add New Buyer</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {categories
                .filter((c) => c.type !== 'calculator')
                .map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setBuyerForm((p) => ({ ...p, categoryId: c._id }))}
                    className={`pill ${buyerForm.categoryId === c._id ? 'active' : ''}`}
                  >
                    {c.name.en}
                  </button>
                ))}
            </div>
            <input
              className="input"
              placeholder="Buyer Name"
              value={buyerForm.name}
              onChange={(e) => setBuyerForm((p) => ({ ...p, name: e.target.value }))}
            />
            <input
              className="input"
              placeholder="Phone (+91...)"
              value={buyerForm.phone}
              onChange={(e) => setBuyerForm((p) => ({ ...p, phone: e.target.value }))}
            />
            <input
              className="input"
              placeholder="WhatsApp Number (digits, e.g. 9198...)"
              value={buyerForm.whatsappNumber}
              onChange={(e) => setBuyerForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
            />
            <input
              className="input"
              placeholder="Buyer Address"
              value={buyerForm.address}
              onChange={(e) => setBuyerForm((p) => ({ ...p, address: e.target.value }))}
            />
            <input
              className="input"
              placeholder="Optional Note"
              value={buyerForm.note}
              onChange={(e) => setBuyerForm((p) => ({ ...p, note: e.target.value }))}
            />
            <button type="button" className="btn btn-primary" onClick={handleAddBuyer}>
              Add Buyer
            </button>
          </div>

          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Buyers (Server-Side Paged)</h3>
            {buyers.map((b) => (
              <div
                key={b._id}
                style={{
                  padding: '10px 0',
                  borderBottom: '1px solid #f1f5f9',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{b.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {b.phone} · WA: {b.whatsappNumber}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{b.address}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteBuyer(b._id)}
                  style={{ border: 'none', background: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                  aria-label="Delete buyer"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
            <PaginationBar
              page={buyersPage}
              meta={buyersMeta}
              onPrev={() => loadBuyers(buyersPage - 1)}
              onNext={() => loadBuyers(buyersPage + 1)}
            />
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid-2">
          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Menu Categories</h3>
            <input
              className="input"
              placeholder="Slug (e.g. crab-buyers)"
              value={catForm.slug}
              onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))}
            />
            <input
              className="input"
              placeholder="English Title"
              value={catForm.nameEn}
              onChange={(e) => setCatForm((p) => ({ ...p, nameEn: e.target.value }))}
            />
            <input
              className="input"
              placeholder="Telugu Title (optional)"
              value={catForm.nameTe}
              onChange={(e) => setCatForm((p) => ({ ...p, nameTe: e.target.value }))}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              {(['price_list', 'buyers', 'calculator'] as const).map((tVal) => (
                <button
                  key={tVal}
                  type="button"
                  onClick={() => setCatForm((p) => ({ ...p, type: tVal }))}
                  className={`pill ${catForm.type === tVal ? 'active' : ''}`}
                >
                  {tVal}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={handleAddCategory}>
              Add Menu Category
            </button>

            <div className="stack" style={{ gap: 6, marginTop: 8 }}>
              {adminCategories.map((c) => (
                <div
                  key={c._id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '6px 0',
                    borderBottom: '1px solid #f1f5f9',
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{c.name.en}</span>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-dark)' }}>
                    {c.type}
                  </span>
                </div>
              ))}
              <PaginationBar
                page={catPage}
                meta={catMeta}
                onPrev={() => loadSettings(catPage - 1)}
                onNext={() => loadSettings(catPage + 1)}
              />
            </div>
          </div>

          <div className="stack">
            <div className="card stack">
              <h3 style={{ margin: 0, fontSize: 16 }}>Weather API Configuration</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(['open-meteo', 'openweathermap', 'weatherapi', 'custom'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setWeatherForm((prev) => ({ ...prev, provider: p }))}
                    className={`pill ${weatherForm.provider === p ? 'active' : ''}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <input
                className="input"
                placeholder="Weather API URL"
                value={weatherForm.apiUrl}
                onChange={(e) => setWeatherForm((p) => ({ ...p, apiUrl: e.target.value }))}
              />
              <input
                className="input"
                type="password"
                placeholder={
                  weatherForm.maskedApiKey
                    ? `API Key (${weatherForm.maskedApiKey})`
                    : 'API Key (not needed for Open-Meteo)'
                }
                value={weatherForm.apiKey}
                onChange={(e) => setWeatherForm((p) => ({ ...p, apiKey: e.target.value }))}
              />
              <input
                className="input"
                placeholder="Location Name"
                value={weatherForm.locationName}
                onChange={(e) => setWeatherForm((p) => ({ ...p, locationName: e.target.value }))}
              />
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  className="input"
                  placeholder="Lat"
                  value={weatherForm.defaultLat}
                  onChange={(e) => setWeatherForm((p) => ({ ...p, defaultLat: e.target.value }))}
                />
                <input
                  className="input"
                  placeholder="Lon"
                  value={weatherForm.defaultLon}
                  onChange={(e) => setWeatherForm((p) => ({ ...p, defaultLon: e.target.value }))}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={handleSaveWeather}>
                Save Weather API
              </button>
            </div>

            <div className="card stack">
              <h3 style={{ margin: 0, fontSize: 16 }}>Default WhatsApp Number</h3>
              <input
                className="input"
                placeholder="Primary WhatsApp (e.g. 919848011223)"
                value={waForm.number}
                onChange={(e) => setWaForm((p) => ({ ...p, number: e.target.value }))}
              />
              <input
                className="input"
                placeholder="Pre-filled message"
                value={waForm.defaultMessage}
                onChange={(e) => setWaForm((p) => ({ ...p, defaultMessage: e.target.value }))}
              />
              <button type="button" className="btn btn-primary" onClick={handleSaveWhatsapp}>
                Save WhatsApp Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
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
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
      <button type="button" className="btn btn-secondary" disabled={!meta.hasPrev} onClick={onPrev}>
        Prev
      </button>
      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
        Page {page} / {meta.totalPages}
      </span>
      <button type="button" className="btn btn-secondary" disabled={!meta.hasNext} onClick={onNext}>
        Next
      </button>
    </div>
  );
}
