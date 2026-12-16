import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme';
import { WeatherData } from '../types';

interface WeatherBannerProps {
  weather: WeatherData | null;
}

export function WeatherBanner({ weather }: WeatherBannerProps) {
  const { t } = useTranslation();

  if (!weather) {
    return null;
  }

  const advisoryColors: Record<WeatherData['pondAdvisoryKey'], string> = {
    clear: '#DCFCE7',
    rain_watch: '#DBEAFE',
    heat_watch: '#FEF3C7',
    wind_watch: '#E0E7FF',
  };

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.locGroup}>
          <Ionicons name="partly-sunny-outline" size={22} color={COLORS.primary} />
          <View>
            <Text style={styles.title}>{t('weatherTitle')} · {weather.locationName}</Text>
            <Text style={styles.condition}>{weather.condition}</Text>
          </View>
        </View>
        <Text style={styles.temp}>{weather.temperatureC}°C</Text>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.metaText}>{t('humidity')}: {weather.humidity}%</Text>
        <Text style={styles.metaText}>{t('wind')}: {weather.windKmh} km/h</Text>
      </View>

      <View
        style={[
          styles.advisory,
          { backgroundColor: advisoryColors[weather.pondAdvisoryKey] || '#F1F5F9' },
        ]}
      >
        <Ionicons name="water-outline" size={15} color={COLORS.primaryDark} />
        <Text style={styles.advisoryText}>{t(`advisory_${weather.pondAdvisoryKey}`)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  locGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  condition: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  temp: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primary,
  },
  metaRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 8,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  advisory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  advisoryText: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
    flex: 1,
  },
});
