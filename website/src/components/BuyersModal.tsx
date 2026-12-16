import { MapPin, MessageCircle, Phone, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../api/client';
import { BuyerItem } from '../types';

interface BuyersModalProps {
  visible: boolean;
  onClose: () => void;
  buyers: BuyerItem[];
  categoryId?: string;
  categoryLabel: string;
  selectedCount?: number;
  selectedCountLabel?: string;
  defaultWhatsapp?: { number?: string; defaultMessage?: string } | null;
}

export function BuyersModal({
  visible,
  onClose,
  buyers,
  categoryId,
  categoryLabel,
  selectedCount,
  selectedCountLabel,
  defaultWhatsapp,
}: BuyersModalProps) {
  const { t } = useTranslation();
  if (!visible) return null;

  const logEvent = (actionType: 'call_click' | 'whatsapp_click', buyerId?: string) => {
    apiClient
      .post('/events/sell', {
        actionType,
        categoryId,
        buyerId,
        count: selectedCount,
      })
      .catch(() => {});
  };

  const displayCount =
    selectedCountLabel ||
    (selectedCount !== undefined
      ? selectedCount === 30
        ? '20-30'
        : String(selectedCount)
      : undefined);

  const buildWhatsappUrl = (numberRaw: string) => {
    const digits = numberRaw.replace(/\D/g, '');
    const text = displayCount
      ? t('interestCountMessage', { count: displayCount, category: categoryLabel })
      : defaultWhatsapp?.defaultMessage || t('interestMessage', { category: categoryLabel });
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            padding: 16,
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{t('selectBuyers')}</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {categoryLabel}
              {displayCount ? ` · ${displayCount} count` : ''}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            style={{ background: 'var(--surface)', color: 'var(--text)' }}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="stack" style={{ padding: 16 }}>
          {buyers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>
              <p>{t('noBuyers')}</p>
              {defaultWhatsapp?.number && (
                <a
                  href={buildWhatsappUrl(defaultWhatsapp.number)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-whatsapp"
                  style={{ textDecoration: 'none' }}
                  onClick={() => logEvent('whatsapp_click')}
                >
                  <MessageCircle size={17} />
                  <span>{t('whatsappBuyer')}</span>
                </a>
              )}
            </div>
          ) : (
            buyers.map((buyer) => {
              const cleanPhone = buyer.phone.replace(/[^+\d]/g, '');
              return (
                <div
                  key={buyer._id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 14,
                    background: 'var(--surface)',
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{buyer.name}</div>
                  {buyer.note && (
                    <div style={{ fontSize: 12, color: 'var(--primary-dark)', fontWeight: 600 }}>
                      {buyer.note}
                    </div>
                  )}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 6,
                      marginTop: 8,
                      fontSize: 13,
                      color: 'var(--text-muted)',
                    }}
                  >
                    <MapPin size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      {t('buyerAddress')}: {buyer.address}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                    <a
                      href={`tel:${cleanPhone}`}
                      className="btn btn-call"
                      style={{ flex: 1, textDecoration: 'none' }}
                      onClick={() => logEvent('call_click', buyer._id)}
                    >
                      <Phone size={16} />
                      <span>{t('callBuyer')}</span>
                    </a>
                    <a
                      href={buildWhatsappUrl(buyer.whatsappNumber)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-whatsapp"
                      style={{ flex: 1, textDecoration: 'none' }}
                      onClick={() => logEvent('whatsapp_click', buyer._id)}
                    >
                      <MessageCircle size={16} />
                      <span>{t('whatsappBuyer')}</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
