import { toPng } from 'html-to-image';
import { Banknote, CloudOff, MessageCircle, Phone, Share2 } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../api/client';
import { CalculatorView } from '../components/CalculatorView';
import { CountAnalyticsSection } from '../components/CountAnalyticsSection';
import { getLocalizedText } from '../i18n';
import {
  AnalyticsRange,
  BuyerItem,
  CategoryItem,
  PriceAnalyticsPayload,
  PriceItem,
  SupportedLanguage,
} from '../types';

interface FarmerWorkspaceProps {
  activeCategory: CategoryItem | null;
  language: SupportedLanguage;
  prices: PriceItem[];
  updatedAt: string | null;
  analytics: PriceAnalyticsPayload | null;
  analyticsRange: AnalyticsRange;
  analyticsLoading: boolean;
  selectedCounts: number[];
  onSelectAnalyticsRange: (
    range: AnalyticsRange,
    customStart?: string,
    customEnd?: string
  ) => void;
  onToggleCount: (count: number) => void;
  buyers: BuyerItem[];
  offlineMode: boolean;
  onOpenSellModal: (count?: number) => void;
}

export function FarmerWorkspace({
  activeCategory,
  language,
  prices,
  updatedAt,
  analytics,
  analyticsRange,
  analyticsLoading,
  selectedCounts,
  onSelectAnalyticsRange,
  onToggleCount,
  buyers,
  offlineMode,
  onOpenSellModal,
}: FarmerWorkspaceProps) {
  const { t } = useTranslation();
  const rateCardRef = useRef<HTMLDivElement>(null);

  const categoryTitle = activeCategory
    ? getLocalizedText(activeCategory.name, language)
    : t('liveRates');

  const handleDownloadOrShareRateCard = async () => {
    if (!rateCardRef.current) return;
    try {
      const dataUrl = await toPng(rateCardRef.current, { pixelRatio: 2, backgroundColor: '#ffffff' });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], 'mk-aqua-rates.png', { type: 'image/png' });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: t('appName'),
        });
        return;
      }

      const link = document.createElement('a');
      link.download = 'mk-aqua-rates.png';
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
            background: '#e0f4fc',
            color: '#082744',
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
                    {!activeCategory || activeCategory.slug === 'prawns-buyers'
                      ? t('prawnsPriceLive')
                      : categoryTitle}
                  </h2>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {t('updatedAt')}:{' '}
                    {updatedAt ? new Date(updatedAt).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <img
                    src="/logo.jpg"
                    alt={t('appName')}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 7,
                      objectFit: 'cover',
                      border: '1px solid var(--border)',
                    }}
                  />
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
                  {[...prices]
                    .sort((a, b) => b.count - a.count)
                    .map((item) => {
                    const delta = item.previousPrice ? item.price - item.previousPrice : 0;
                    const trendColor =
                      delta > 0
                        ? 'var(--success)'
                        : delta < 0
                          ? 'var(--danger)'
                          : 'var(--primary-dark)';
                    return (
                      <tr
                        key={item._id}
                        className="clickable"
                        onClick={() => onOpenSellModal(item.count)}
                      >
                        <td style={{ fontWeight: 700 }}>
                          {item.countLabel || (item.count === 30 ? '20-30' : item.count)} Count
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800, color: trendColor, fontSize: 18 }}>
                          ₹{item.price}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            fontSize: 13,
                            color:
                              delta > 0
                                ? 'var(--success)'
                                : delta < 0
                                  ? 'var(--danger)'
                                  : 'var(--text-muted)',
                          }}
                        >
                          {delta > 0
                            ? `▲ +₹${delta}`
                            : delta < 0
                              ? `▼ -₹${Math.abs(delta)}`
                              : '— ₹0'}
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

          <CountAnalyticsSection
            analytics={analytics}
            activeRange={analyticsRange}
            selectedCounts={selectedCounts}
            loading={analyticsLoading}
            onSelectRange={onSelectAnalyticsRange}
            onToggleCount={onToggleCount}
          />
        </div>
      )}
    </div>
  );
}
