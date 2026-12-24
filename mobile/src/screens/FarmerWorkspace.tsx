import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Image,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ViewShot, { ViewShotRef } from 'react-native-view-shot';
import { apiClient } from '../api/client';
import { CalculatorView } from '../components/CalculatorView';
import { CountAnalyticsSection } from '../components/CountAnalyticsSection';
import {
  FadeInView,
  GoldSheenOverlay,
  PulseDot,
  ScalePressable,
  StaggeredRow,
} from '../components/Motion';
import { getLocalizedText } from '../i18n';
import { COLORS, CURRENCY_FONT, FONTS, formatINR, LAYOUT, SHADOW, SHADOW_STRONG } from '../theme';
import {
  AnalyticsRange,
  BuyerItem,
  CategoryItem,
  PriceAnalyticsPayload,
  PriceItem,
  SupportedLanguage,
} from '../types';
import { formatDateDMY } from '../utils/dateFormat';
import { shareRateCardOnWeb } from '../utils/shareRateCardWeb';

interface FarmerWorkspaceProps {
  activeCategory: CategoryItem | null;
  language: SupportedLanguage;
  prices: PriceItem[];
  updatedAt: string | null;
  analytics: PriceAnalyticsPayload | null;
  analyticsRange: AnalyticsRange;
  analyticsLoading: boolean;
  selectedCount: number;
  onSelectAnalyticsRange: (
    range: AnalyticsRange,
    customStart?: string,
    customEnd?: string
  ) => void;
  onSelectCount: (count: number) => void;
  buyers: BuyerItem[];
  defaultWhatsapp?: { number?: string; defaultMessage?: string } | null;
  offlineMode: boolean;
  refreshing: boolean;
  onRefresh: () => void;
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
  selectedCount,
  onSelectAnalyticsRange,
  onSelectCount,
  buyers,
  defaultWhatsapp,
  offlineMode,
  refreshing,
  onRefresh,
  onOpenSellModal,
}: FarmerWorkspaceProps) {
  const { t } = useTranslation();
  const rateCardRef = useRef<ViewShotRef>(null);

  const categoryTitle = activeCategory
    ? getLocalizedText(activeCategory.name, language)
    : t('liveRates');

  const handleShareScreenshot = async () => {
    if (Platform.OS === 'web') {
      try {
        const result = await shareRateCardOnWeb({
          title:
            !activeCategory || activeCategory.slug === 'prawns-buyers'
              ? t('prawnsPriceLive')
              : categoryTitle,
          updatedAt,
          prices,
          appName: t('appName'),
          whatsappNumber: defaultWhatsapp?.number,
        });
        if (result === 'downloaded') {
          if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert('Rate card image downloaded! You can now share it on WhatsApp or anywhere.');
          } else {
            Alert.alert('Downloaded', 'Rate card image downloaded.');
          }
        }
      } catch {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert('Could not generate the rate card image. Please try again.');
        } else {
          Alert.alert('Share failed', 'Could not capture price screenshot.');
        }
      }
      return;
    }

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
      .catch(() => { });
    await Linking.openURL(`tel:${buyer.phone.replace(/[^+\d]/g, '')}`).catch(() => { });
  };

  const quickWhatsappBuyer = async (buyer: BuyerItem) => {
    apiClient
      .post('/events/sell', {
        actionType: 'whatsapp_click',
        categoryId: activeCategory?._id,
        buyerId: buyer._id,
      })
      .catch(() => { });
    const digits = buyer.whatsappNumber.replace(/\D/g, '');
    const msg = t('interestMessage', { category: categoryTitle });
    await Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`).catch(() => { });
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollOuter}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={COLORS.primary}
          colors={[COLORS.primary, COLORS.accent]}
        />
      }
    >
      <View style={styles.inner}>
        {offlineMode && (
          <FadeInView delay={0}>
            <View style={styles.offlineBanner}>
              <Ionicons name="cloud-offline-outline" size={16} color={COLORS.warning} />
              <Text style={styles.offlineText}>{t('offlineNotice')}</Text>
            </View>
          </FadeInView>
        )}

        {activeCategory?.type === 'calculator' ? (
          <FadeInView delay={40}>
            <CalculatorView />
          </FadeInView>
        ) : activeCategory?.type === 'buyers' ? (
          <View style={{ gap: 12 }}>
            <FadeInView delay={0}>
              <Text style={styles.sectionHeading}>{categoryTitle}</Text>
            </FadeInView>
            {buyers.length === 0 ? (
              <FadeInView delay={60}>
                <View style={styles.card}>
                  <Text style={styles.muted}>{t('noBuyers')}</Text>
                </View>
              </FadeInView>
            ) : (
              buyers.map((buyer, idx) => (
                <FadeInView key={buyer._id} delay={Math.min(idx * 55, 320)}>
                  <View style={styles.card}>
                    <View style={styles.buyerHeader}>
                      <View style={styles.buyerAvatar}>
                        <Ionicons name="business-outline" size={19} color={COLORS.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.buyerName}>{buyer.name}</Text>
                        {buyer.note ? <Text style={styles.buyerNote}>{buyer.note}</Text> : null}
                      </View>
                    </View>
                    <View style={styles.addressRow}>
                      <Ionicons name="location-outline" size={15} color={COLORS.textMuted} />
                      <Text style={styles.address}>{buyer.address}</Text>
                    </View>
                    <View style={styles.actionRow}>
                      <ScalePressable
                        style={[styles.smallBtn, { backgroundColor: COLORS.call }]}
                        onPress={() => quickCallBuyer(buyer)}
                        scaleTo={0.96}
                      >
                        <Ionicons name="call" size={15} color="#FFFFFF" />
                        <Text style={styles.smallBtnText}>{t('callBuyer')}</Text>
                      </ScalePressable>
                      <ScalePressable
                        style={[styles.smallBtn, { backgroundColor: COLORS.whatsapp }]}
                        onPress={() => quickWhatsappBuyer(buyer)}
                        scaleTo={0.96}
                      >
                        <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                        <Text style={styles.smallBtnText}>{t('whatsappBuyer')}</Text>
                      </ScalePressable>
                    </View>
                  </View>
                </FadeInView>
              ))
            )}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {/* Royal Market Pulse Hero Strip */}
            {prices.length > 0 && (() => {
              const sorted = [...prices].sort((a, b) => b.price - a.price);
              const topItem = sorted[0];
              const upCount = prices.filter(
                (p) => p.previousPrice > 0 && p.price > p.previousPrice
              ).length;
              const downCount = prices.filter(
                (p) => p.previousPrice > 0 && p.price < p.previousPrice
              ).length;
              const moodText =
                upCount > downCount
                  ? '▲ Rising'
                  : downCount > upCount
                    ? '▼ Cooling'
                    : '— Steady';
              const moodColor =
                upCount > downCount
                  ? '#6EE7B7'
                  : downCount > upCount
                    ? '#FCA5A5'
                    : '#FDE68A';
              return (
                <FadeInView delay={0}>
                  <View style={styles.pulseCard}>
                    <View style={styles.pulseItem}>
                      <Text style={styles.pulseLabel}>TOP RATE</Text>
                      <Text style={styles.pulseValue}>{formatINR(topItem.price)}</Text>
                      <Text style={styles.pulseSub}>
                        {topItem.countLabel || (topItem.count === 30 ? '20-30' : topItem.count)}c
                      </Text>
                    </View>
                    <View style={styles.pulseDivider} />
                    <View style={styles.pulseItem}>
                      <Text style={styles.pulseLabel}>COUNTS</Text>
                      <Text style={styles.pulseValue}>{prices.length}</Text>
                      <Text style={styles.pulseSub}>Live Today</Text>
                    </View>
                    <View style={styles.pulseDivider} />
                    <View style={styles.pulseItem}>
                      <Text style={styles.pulseLabel}>MARKET</Text>
                      <Text style={[styles.pulseMood, { color: moodColor }]}>{moodText}</Text>
                      <Text style={styles.pulseSub}>{formatDateDMY(updatedAt || new Date())}</Text>
                    </View>
                  </View>
                </FadeInView>
              );
            })()}

            <FadeInView delay={50}>
              <ViewShot
                ref={rateCardRef}
                options={{ format: 'png', quality: 0.95 }}
                style={styles.rateCard}
              >
                <View style={styles.rateCardHeader}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <View style={styles.liveRow}>
                      <View style={styles.livePill}>
                        <PulseDot color={COLORS.success} size={6} />
                        <Text style={styles.livePillText}>{t('liveBadge')}</Text>
                      </View>
                      <Text style={styles.rateCardDate}>
                        {formatDateDMY(updatedAt || new Date())}
                      </Text>
                    </View>
                    <Text style={styles.rateCardTitle}>
                      {!activeCategory || activeCategory.slug === 'prawns-buyers'
                        ? t('prawnsPriceLive')
                        : categoryTitle}
                    </Text>
                  </View>
                  <View style={styles.brandRow}>
                    <Image source={require('../../assets/logo.jpg')} style={styles.brandLogo} />
                    <Text style={styles.brandTag}>{t('appName')}</Text>
                  </View>
                </View>

                <View style={styles.tableHeader}>
                  <Text style={[styles.th, { flex: 1.2 }]}>{t('countLabel')}</Text>
                  <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>{t('priceLabel')}</Text>
                  <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>{t('changeLabel')}</Text>
                </View>

                {[...prices]
                  .sort((a, b) => b.count - a.count)
                  .map((item, idx, arr) => {
                    const delta = item.previousPrice ? item.price - item.previousPrice : 0;
                    const trendColor =
                      delta > 0
                        ? '#059669'
                        : delta < 0
                          ? COLORS.danger
                          : '#047857';
                    const hasChange = delta !== 0;
                    const badgeBg =
                      delta > 0
                        ? COLORS.successBg
                        : delta < 0
                          ? COLORS.dangerBg
                          : 'transparent';
                    const badgeBorder =
                      delta > 0
                        ? COLORS.successBorder
                        : delta < 0
                          ? COLORS.dangerBorder
                          : 'transparent';
                    const badgeTextColor =
                      delta > 0
                        ? COLORS.success
                        : delta < 0
                          ? COLORS.danger
                          : COLORS.textMuted;

                    return (
                      <StaggeredRow key={item._id} index={idx}>
                        <ScalePressable
                          style={[
                            styles.tableRow,
                            idx === arr.length - 1 && { borderBottomWidth: 0 },
                          ]}
                          onPress={() => onOpenSellModal(item.count)}
                          scaleTo={0.985}
                        >
                          <View style={{ flex: 1.2 }}>
                            <Text style={styles.tdCount} numberOfLines={1}>
                              {item.countLabel || (item.count === 30 ? '20-30' : item.count)} Count
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.tdPrice,
                              { flex: 1, textAlign: 'right', color: trendColor },
                            ]}
                          >
                            {formatINR(item.price)}
                          </Text>
                          <View style={{ flex: 0.95, alignItems: 'flex-end' }}>
                            <View
                              style={[
                                hasChange ? styles.deltaBadge : styles.deltaPlain,
                                hasChange && { backgroundColor: badgeBg, borderColor: badgeBorder },
                              ]}
                            >
                              <Text style={[styles.tdDelta, { color: badgeTextColor }]}>
                                {delta > 0
                                  ? `▲ +${formatINR(delta)}`
                                  : delta < 0
                                    ? `▼ -${formatINR(Math.abs(delta))}`
                                    : `— ${formatINR(0)}`}
                              </Text>
                            </View>
                          </View>
                        </ScalePressable>
                      </StaggeredRow>
                    );
                  })}

                {/* Branded footer for WhatsApp / social rate-card screenshots */}
                <View style={styles.rateCardFooter}>
                  <View style={styles.footerBrand}>
                    <Image source={require('../../assets/logo.jpg')} style={styles.footerLogo} />
                    <Text style={styles.footerTitle}>{t('appName')}</Text>
                  </View>
                  <View style={styles.footerRight}>
                    {defaultWhatsapp?.number ? (
                      <View style={styles.footerWaBadge}>
                        <Ionicons name="logo-whatsapp" size={12} color="#FFFFFF" />
                        <Text style={styles.footerWaText}>
                          +{defaultWhatsapp.number.replace(/\D/g, '')}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={styles.footerDate}>{formatDateDMY(updatedAt || new Date())}</Text>
                  </View>
                </View>
              </ViewShot>
            </FadeInView>

            <FadeInView delay={110}>
              <View style={styles.ctaRow}>
                <ScalePressable
                  style={styles.sellBtn}
                  onPress={() => onOpenSellModal()}
                  scaleTo={0.96}
                >
                  <GoldSheenOverlay />
                  <Ionicons name="cash-outline" size={18} color="#FDE68A" />
                  <Text style={styles.sellBtnText}>{t('sellNow')}</Text>
                </ScalePressable>

                <ScalePressable
                  style={styles.shareBtn}
                  onPress={handleShareScreenshot}
                  scaleTo={0.96}
                >
                  <Ionicons name="share-social-outline" size={18} color="#0B2545" />
                  <Text style={styles.shareBtnText}>{t('sharePriceCard')}</Text>
                </ScalePressable>
              </View>
            </FadeInView>

            <FadeInView delay={150}>
              <CountAnalyticsSection
                analytics={analytics}
                activeRange={analyticsRange}
                selectedCount={selectedCount}
                categoryId={activeCategory?._id}
                loading={analyticsLoading}
                onSelectRange={onSelectAnalyticsRange}
                onSelectCount={onSelectCount}
              />
            </FadeInView>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollOuter: {
    padding: 10,
    paddingBottom: 36,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    gap: 10,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  offlineText: { fontSize: 12.5, fontFamily: FONTS.semiBold, color: COLORS.warning },
  sectionHeading: {
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    marginTop: 4,
    letterSpacing: -0.2,
  },
  pulseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B2545',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: 'rgba(212,175,55,0.45)',
    ...SHADOW_STRONG,
  },
  pulseItem: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  pulseDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(253,230,138,0.28)',
  },
  pulseLabel: {
    fontSize: 9,
    fontFamily: FONTS.bold,
    color: '#FDE68A',
    letterSpacing: 0.7,
  },
  pulseValue: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: CURRENCY_FONT,
    color: '#FFFFFF',
  },
  pulseMood: {
    fontSize: 13.5,
    fontFamily: FONTS.bold,
  },
  pulseSub: {
    fontSize: 9.5,
    fontFamily: FONTS.medium,
    color: '#CBD5E1',
  },
  rateCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingTop: 0,
    paddingBottom: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(212,175,55,0.38)',
    overflow: 'hidden',
    ...SHADOW,
  },
  rateCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    backgroundColor: COLORS.ivory,
    marginHorizontal: -13,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 10,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 3,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 16,
  },
  livePillText: {
    fontSize: 9.5,
    fontFamily: FONTS.bold,
    color: COLORS.success,
    letterSpacing: 0.4,
  },
  rateCardTitle: {
    fontSize: 16,
    fontFamily: FONTS.display,
    color: '#0B2545',
    flexShrink: 1,
    letterSpacing: 0.15,
  },
  rateCardDate: {
    fontSize: 11.5,
    color: '#B45309',
    fontFamily: FONTS.bold,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  brandLogo: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  brandTag: {
    color: '#92400E',
    fontFamily: FONTS.bold,
    fontSize: 10.5,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: '#FDE68A',
  },
  th: {
    fontSize: 10.5,
    fontFamily: FONTS.bold,
    color: '#B45309',
    letterSpacing: 0.35,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  tdCount: { fontSize: 13.5, fontFamily: FONTS.bold, color: '#0B2545' },
  tdPrice: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#047857',
    fontFamily: CURRENCY_FONT,
  },
  deltaBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  deltaPlain: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  tdDelta: { fontSize: 11, fontWeight: '600', fontFamily: CURRENCY_FONT },
  ctaRow: { flexDirection: 'row', gap: 10 },
  sellBtn: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#047857',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.45)',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    overflow: 'hidden',
    ...SHADOW_STRONG,
  },
  sellBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 14,
    flexShrink: 1,
    textAlign: 'center',
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.card,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    ...SHADOW,
  },
  shareBtnText: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.bold,
    fontSize: 13.5,
    flexShrink: 1,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    ...SHADOW,
  },
  buyerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  buyerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyerName: { fontSize: 16, fontFamily: FONTS.bold, color: COLORS.text, flexShrink: 1 },
  buyerNote: { fontSize: 12, fontFamily: FONTS.semiBold, color: COLORS.accent, flexShrink: 1 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  address: { fontSize: 13, fontFamily: FONTS.medium, color: COLORS.textMuted, flex: 1 },
  muted: { fontSize: 13, fontFamily: FONTS.medium, color: COLORS.textMuted },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  smallBtnText: { color: '#FFFFFF', fontFamily: FONTS.bold, fontSize: 14 },
  rateCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.primary,
    marginTop: 10,
    marginHorizontal: -13,
    marginBottom: -12,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  footerLogo: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  footerTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONTS.extraBold,
    letterSpacing: 0.2,
  },
  footerTagline: {
    color: '#CBE7F5',
    fontSize: 10,
    fontFamily: FONTS.medium,
  },
  footerRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  footerWaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.whatsapp,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  footerWaText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontFamily: FONTS.bold,
  },
  footerDate: {
    color: '#CBE7F5',
    fontSize: 10,
    fontFamily: FONTS.semiBold,
  },
});
