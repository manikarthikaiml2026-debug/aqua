import { Droplets, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WeatherData } from '../types';

export function WeatherBanner({ weather }: { weather: WeatherData | null }) {
  const { t } = useTranslation();
  if (!weather) return null;

  const advisoryBg: Record<WeatherData['pondAdvisoryKey'], string> = {
    clear: '#dcfce7',
    rain_watch: '#dbeafe',
    heat_watch: '#fef3c7',
    wind_watch: '#e0e7ff',
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sun size={22} color="var(--primary)" />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>
              {t('weatherTitle')} · {weather.locationName}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{weather.condition}</div>
          </div>
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--primary)' }}>
          {weather.temperatureC}°C
        </div>
      </div>

      <div style={{ display: 'flex', gap: 18, marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
        <span>{t('humidity')}: {weather.humidity}%</span>
        <span>{t('wind')}: {weather.windKmh} km/h</span>
      </div>

      <div
        style={{
          marginTop: 10,
          background: advisoryBg[weather.pondAdvisoryKey] || '#f1f5f9',
          borderRadius: 8,
          padding: '8px 10px',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <Droplets size={15} color="var(--primary-dark)" />
        <span>{t(`advisory_${weather.pondAdvisoryKey}`)}</span>
      </div>
    </div>
  );
}
