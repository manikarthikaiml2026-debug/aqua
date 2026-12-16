import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export function CalculatorView() {
  const { t } = useTranslation();
  const [totalKg, setTotalKg] = useState('1000');
  const [ratePerKg, setRatePerKg] = useState('375');
  const [count, setCount] = useState('50');
  const [totalFeedKg, setTotalFeedKg] = useState('1350');

  const kg = Number(totalKg) || 0;
  const rate = Number(ratePerKg) || 0;
  const cnt = Number(count) || 0;
  const feed = Number(totalFeedKg) || 0;

  const estimatedValue = Math.round(kg * rate);
  const avgWeightGrams = cnt > 0 ? (1000 / cnt).toFixed(1) : '0';
  const fcr = kg > 0 ? (feed / kg).toFixed(2) : '0.00';

  return (
    <div className="card stack" style={{ maxWidth: 560 }}>
      <h2 style={{ margin: 0, fontSize: 18 }}>{t('calculatorTitle')}</h2>

      <div>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
          {t('totalKg')}
        </label>
        <input className="input" type="number" value={totalKg} onChange={(e) => setTotalKg(e.target.value)} />
      </div>

      <div>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
          {t('ratePerKg')}
        </label>
        <input className="input" type="number" value={ratePerKg} onChange={(e) => setRatePerKg(e.target.value)} />
      </div>

      <div>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
          {t('shrimpCount')}
        </label>
        <input className="input" type="number" value={count} onChange={(e) => setCount(e.target.value)} />
      </div>

      <div>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
          {t('totalFeedKg')}
        </label>
        <input className="input" type="number" value={totalFeedKg} onChange={(e) => setTotalFeedKg(e.target.value)} />
      </div>

      <div
        style={{
          background: 'var(--primary-light)',
          color: 'var(--primary-dark)',
          borderRadius: 12,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
          <span>{t('estimatedValue')}</span>
          <span>₹{estimatedValue.toLocaleString('en-IN')}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
          <span>{t('avgBodyWeight')}</span>
          <span>{avgWeightGrams} g</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
          <span>{t('fcrResult')}</span>
          <span>{fcr}</span>
        </div>
      </div>
    </div>
  );
}
