import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ViewShot, { ViewShotRef } from 'react-native-view-shot';
import { apiClient } from '../api/client';
import { CalculatorView } from '../components/CalculatorView';
import { TrendChart } from '../components/TrendChart';
import { WeatherBanner } from '../components/WeatherBanner';
import { getLocalizedText } from '../i18n';
import { COLORS } from '../theme';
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
  refreshing: boolean;
  onRefresh: () => void;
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
  refreshing,
  onRefresh,
  onOpenSellModal,
}: FarmerWorkspaceProps) {
  const { t } = useTranslation();
  const rateCardRef = useRef<ViewShotRef>(null);

  const categoryTitle = activeCategory ? getLocalizedText(activeCategory.name, language) : t('liveRates');
  const availableCounts = prices.length > 0 ? prices.map((p) => p.count) : [100, 90, 80];

  const handleShareScreenshot = async () => {
    try {
      const uri = await rateCardRef.current?.capture?.();
      if (!uri) {
        Alert.alert('Share failed', 'Could not capture price screenshot.');
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Share unavailable', 'Sharing is not supported on this device.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: t('sharePriceCard'),
      });
    } catch {
      Alert.alert('Share failed', 'Could not capture price screenshot.');
    }
  };

  const quickCallBuyer = async (buyer: BuyerItem) => {
    apiClient
      .post('/events/sell', {
        actionType: 'call_click',
        categoryId: activeCategory?._id,
        buyerId: buyer._id,
      })
      .catch(() => {});
    await Linking.openURL(`tel:${buyer.phone.replace(/[^+\d]/g, '')}`).catch(() => {});
  };

  const quickWhatsappBuyer = async (buyer: BuyerItem) => {
    apiClient
      .post('/events/sell', {
        actionType: 'whatsapp_click',
        categoryId: activeCategory?._id,
        buyerId: buyer._id,
      })
      .catch(() => {});
    const digits = buyer.whatsappNumber.replace(/\D/g, '');
    const msg = t('interestMessage', { category: categoryTitle });
    await Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`).catch(() => {});
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {offlineMode && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color={COLORS.warning} />
          <Text style={styles.offlineText}>{t('offlineNotice')}</Text>
        </View>
      )}

      <WeatherBanner weather={weather} />

      {activeCategory?.type === 'calculator' ? (
        <CalculatorView />
      ) : activeCategory?.type === 'buyers' ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.sectionHeading}>{categoryTitle}</Text>
          {buyers.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t('noBuyers')}</Text>
            </View>
          ) : (
            buyers.map((buyer) => (
              <View key={buyer._id} style={styles.card}>
                <Text style={styles.buyerName}>{buyer.name}</Text>
                {buyer.note ? <Text style={styles.buyerNote}>{buyer.note}</Text> : null}
                <Text style={styles.address}>
                  {t('buyerAddress')}: {buyer.address}
                </Text>
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: COLORS.call }]}
                    onPress={() => quickCallBuyer(buyer)}
                  >
                    <Ionicons name="call" size={15} color="#FFFFFF" />
                    <Text style={styles.smallBtnText}>{t('callBuyer')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: COLORS.whatsapp }]}
                    onPress={() => quickWhatsappBuyer(buyer)}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                    <Text style={styles.smallBtnText}>{t('whatsappBuyer')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {/* Capturable Branded Daily Price Card for Screenshot Sharing */}
          <ViewShot
            ref={rateCardRef}
            options={{ format: 'png', quality: 0.95 }}
            style={styles.rateCard}
          >
            <View style={styles.rateCardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rateCardTitle}>
                  {categoryTitle} · {selectedState.code}
                </Text>
                <Text style={styles.rateCardDate}>
                  {selectedState.name} · {t('updatedAt')}:{' '}
                  {updatedAt ? new Date(updatedAt).toLocaleDateString() : new Date().toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.brandTag}>{t('appName')}</Text>
            </View>

            <View style={styles.tableHeader}>
              <Text style={[styles.th, { flex: 1 }]}>{t('countLabel')}</Text>
              <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>{t('priceLabel')}</Text>
              <Text style={[styles.th, { flex: 0.9, textAlign: 'right' }]}>{t('changeLabel')}</Text>
            </View>

            {prices.map((item) => {
              const delta = item.previousPrice ? item.price - item.previousPrice : 0;
              return (
                <TouchableOpacity
                  key={item._id}
                  style={styles.tableRow}
                  onPress={() => onOpenSellModal(item.count)}
                >
                  <Text style={[styles.tdCount, { flex: 1 }]}>{item.count} Count</Text>
                  <Text style={[styles.tdPrice, { flex: 1, textAlign: 'right' }]}>
                    ₹{item.price}
                  </Text>
                  <Text
                    style={[
                      styles.tdDelta,
                      {
                        flex: 0.9,
                        textAlign: 'right',
                        color:
                          delta > 0
                            ? COLORS.success
                            : delta < 0
                              ? COLORS.danger
                              : COLORS.textMuted,
                      },
                    ]}
                  >
                    {delta > 0 ? `▲ +₹${delta}` : delta < 0 ? `▼ -₹${Math.abs(delta)}` : '—'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ViewShot>

          <View style={styles.ctaRow}>
            <TouchableOpacity style={styles.sellBtn} onPress={() => onOpenSellModal()}>
              <Ionicons name="cash-outline" size={19} color="#FFFFFF" />
              <Text style={styles.sellBtnText}>{t('sellNow')}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.shareBtn} onPress={handleShareScreenshot}>
              <Ionicons name="share-social-outline" size={18} color={COLORS.primaryDark} />
              <Text style={styles.shareBtnText}>{t('sharePriceCard')}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionHeading}>{t('trend10Day')}</Text>
          <TrendChart
            series={trendSeries}
            selectedCounts={selectedTrendCounts}
            availableCounts={availableCounts}
            onToggleCount={onToggleTrendCount}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 12,
    paddingBottom: 32,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  offlineText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 4,
  },
  rateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rateCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  rateCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  rateCardDate: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  brandTag: {
    backgroundColor: COLORS.primaryLight,
    color: COLORS.primaryDark,
    fontWeight: '800',
    fontSize: 11,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.border,
  },
  th: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tdCount: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  tdPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  tdDelta: {
    fontSize: 12,
    fontWeight: '700',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sellBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    paddingVertical: 13,
    borderRadius: 12,
  },
  sellBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 13,
    borderRadius: 12,
  },
  shareBtnText: {
    color: COLORS.primaryDark,
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  buyerName: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  buyerNote: { fontSize: 12, fontWeight: '600', color: COLORS.primaryDark },
  address: { fontSize: 13, color: COLORS.textMuted },
  muted: { fontSize: 13, color: COLORS.textMuted },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  smallBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
