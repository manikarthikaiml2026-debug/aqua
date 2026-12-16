import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { CountAnalyticsSection } from '../components/CountAnalyticsSection';
import {
  AdminSection,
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

  // Analytics (10d default, lazy-loaded other ranges on click)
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
          limit: '8',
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
        window.alert(err instanceof ApiError ? err.message : 'Failed to load analytics');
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
      window.alert(err instanceof ApiError ? err.message : 'Failed to load settings');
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
        window.alert(
          `Invalid entry on row ${i + 1} ("${row.count || '?'}"). Use numbers (e.g. 40) or ranges (e.g. 20-30, 30-40) with a valid price.`
        );
        return;
      }
      parsed.push({ ...parsedCount, price: priceVal });
    }

    if (parsed.length === 0) {
      window.alert('Enter at least one valid count and price.');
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
      window.alert('Prices updated & 10-day history recorded.');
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
          ...(catForm.nameKn.trim() ? { kn: catForm.nameKn.trim() } : {}),
        },
      });
      setCatForm({ slug: '', nameEn: '', nameTe: '', nameKn: '', type: 'buyers' });
      await Promise.all([loadSettings(1), onRefreshPublicData()]);
      window.alert('Category added to navigation menu.');
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : 'Failed to add category');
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

          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Price Updates Log (Paged)</h3>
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
                    borderBottom: '1px solid #cbe7f5',
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>
                    {row.date.split('-').reverse().join('/')} ·{' '}
                    {row.countLabel || (row.count === 30 ? '20-30' : row.count)}c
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
                        borderBottom: '1px solid #cbe7f5',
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
                style={{ padding: '8px 0', borderBottom: '1px solid #cbe7f5', fontSize: 13.5 }}
              >
                <div style={{ fontWeight: 600 }}>{log.summary}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {log.entityType} · {new Date(log.createdAt).toLocaleString('en-GB')}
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
          <h3 style={{ margin: 0, fontSize: 16 }}>Update Count Prices (INR/kg)</h3>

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

          <div className="stack" style={{ gap: 8 }}>
            {priceDrafts.map((row, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 10 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  type="text"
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
                  borderBottom: '1px solid #cbe7f5',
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
            <input
              className="input"
              placeholder="Kannada Title (optional)"
              value={catForm.nameKn}
              onChange={(e) => setCatForm((p) => ({ ...p, nameKn: e.target.value }))}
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
                    borderBottom: '1px solid #cbe7f5',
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

          <div className="card stack">
            <h3 style={{ margin: 0, fontSize: 16 }}>Default WhatsApp Number</h3>
            <input
              className="input"
              placeholder="Primary WhatsApp (e.g. 919845011223)"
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
