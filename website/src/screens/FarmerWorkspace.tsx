import { toPng } from 'html-to-image';
import { Banknote, CloudOff, MessageCircle, Phone, Share2 } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../api/client';
import { CalculatorView } from '../components/CalculatorView';
import { TrendChart } from '../components/TrendChart';
import { WeatherBanner } from '../components/WeatherBanner';
import { getLocalizedText } from '../i18n';
import {
  BuyerItem,
  CategoryItem,
  PriceItem,
  StateItem,
  SupportedLanguage,
  TrendSeries,
  WeatherData,
} from '../types';

interface FarmerWorkspaceProps {
  activeCategory: CategoryItem | null;
  selectedState: StateItem;
  language: SupportedLanguage;
  prices: PriceItem[];
  updatedAt: string | null;
  trendSeries: TrendSeries[];
  selectedTrendCounts: number[];
  onToggleTrendCount: (count: number) => void;
  buyers: BuyerItem[];
  weather: WeatherData | null;
  offlineMode: boolean;
  onOpenSellModal: (count?: number) => void;
}

export function FarmerWorkspace({
  activeCategory,
  selectedState,
  language,
  prices,
  updatedAt,
  trendSeries,
  selectedTrendCounts,
  onToggleTrendCount,
  buyers,
  weather,
  offlineMode,
  onOpenSellModal,
}: FarmerWorkspaceProps) {
  const { t } = useTranslation();
  const rateCardRef = useRef<HTMLDivElement>(null);

  const categoryTitle = activeCategory
    ? getLocalizedText(activeCategory.name, language)
    : t('liveRates');
  const availableCounts = prices.length > 0 ? prices.map((p) => p.count) : [100, 90, 80];

  const handleDownloadOrShareRateCard = async () => {
    if (!rateCardRef.current) return;
    try {
      const dataUrl = await toPng(rateCardRef.current, { pixelRatio: 2, backgroundColor: '#ffffff' });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `aquaprice-${selectedState.code}.png`, { type: 'image/png' });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${t('appName')} · ${selectedState.code}`,
        });
        return;
      }

      const link = document.createElement('a');
      link.download = `aquaprice-${selectedState.code}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      window.alert('Could not export rate card image.');
    }
  };

  const logClick = (actionType: 'call_click' | 'whatsapp_click', buyerId: string) => {
    apiClient
      .post('/events/sell', {
        actionType,
        categoryId: activeCategory?._id,
        buyerId,
      })
      .catch(() => {});
  };

  return (
    <div className="stack">
      {offlineMode && (
        <div
          style={{
            background: '#fef3c7',
            color: '#92400e',
            padding: '10px 14px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <CloudOff size={16} />
          <span>{t('offlineNotice')}</span>
        </div>
      )}

      <WeatherBanner weather={weather} />

      {activeCategory?.type === 'calculator' ? (
        <CalculatorView />
      ) : activeCategory?.type === 'buyers' ? (
        <div className="stack">
          <h2 style={{ margin: 0, fontSize: 18 }}>{categoryTitle}</h2>
          {buyers.length === 0 ? (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              {t('noBuyers')}
            </div>
          ) : (
            <div className="grid-2">
              {buyers.map((buyer) => {
                const digits = buyer.whatsappNumber.replace(/\D/g, '');
                const msg = t('interestMessage', { category: categoryTitle });
                return (
                  <div key={buyer._id} className="card stack" style={{ gap: 8 }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{buyer.name}</div>
                    {buyer.note && (
                      <div style={{ fontSize: 12, color: 'var(--primary-dark)', fontWeight: 600 }}>
                        {buyer.note}
                      </div>
                    )}
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {t('buyerAddress')}: {buyer.address}
                    </div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                      <a
                        href={`tel:${buyer.phone.replace(/[^+\d]/g, '')}`}
                        className="btn btn-call"
                        style={{ flex: 1, textDecoration: 'none' }}
                        onClick={() => logClick('call_click', buyer._id)}
                      >
                        <Phone size={15} />
                        <span>{t('callBuyer')}</span>
                      </a>
                      <a
                        href={`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-whatsapp"
                        style={{ flex: 1, textDecoration: 'none' }}
                        onClick={() => logClick('whatsapp_click', buyer._id)}
                      >
                        <MessageCircle size={15} />
                        <span>{t('whatsappBuyer')}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid-2">
          <div className="stack">
            <div ref={rateCardRef} className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 12,
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: 18 }}>
                    {categoryTitle} · {selectedState.code}
                  </h2>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {selectedState.name} · {t('updatedAt')}:{' '}
                    {updatedAt ? new Date(updatedAt).toLocaleDateString() : new Date().toLocaleDateString()}
                  </div>
                </div>
                <span
                  style={{
                    background: 'var(--primary-light)',
                    color: 'var(--primary-dark)',
                    padding: '4px 10px',
                    borderRadius: 8,
                    fontSize: 11,
                    fontWeight: 800,
                  }}
                >
                  {t('appName')}
                </span>
              </div>

              <table className="rate-table">
                <thead>
                  <tr>
                    <th>{t('countLabel')}</th>
                    <th style={{ textAlign: 'right' }}>{t('priceLabel')}</th>
                    <th style={{ textAlign: 'right' }}>{t('changeLabel')}</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.map((item) => {
                    const delta = item.previousPrice ? item.price - item.previousPrice : 0;
                    return (
                      <tr
                        key={item._id}
                        className="clickable"
                        onClick={() => onOpenSellModal(item.count)}
                      >
                        <td style={{ fontWeight: 700 }}>{item.count} Count</td>
                        <td style={{ textAlign: 'right', fontWeight: 800, color: 'var(--primary-dark)', fontSize: 16 }}>
                          ₹{item.price}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            fontSize: 12.5,
                            color:
                              delta > 0
                                ? 'var(--success)'
                                : delta < 0
                                  ? 'var(--danger)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          {delta > 0 ? `▲ +₹${delta}` : delta < 0 ? `▼ -₹${Math.abs(delta)}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-accent"
                style={{ flex: 1 }}
                onClick={() => onOpenSellModal()}
              >
                <Banknote size={18} />
                <span>{t('sellNow')}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={handleDownloadOrShareRateCard}
              >
                <Share2 size={17} />
                <span>{t('sharePriceCard')}</span>
              </button>
            </div>
          </div>

          <div className="stack">
            <h2 style={{ margin: 0, fontSize: 18 }}>{t('trend10Day')}</h2>
            <TrendChart
              series={trendSeries}
              selectedCounts={selectedTrendCounts}
              availableCounts={availableCounts}
              onToggleCount={onToggleTrendCount}
            />
          </div>
        </div>
      )}
    </div>
  );
}
