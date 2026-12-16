import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient } from '../api/client';
import { COLORS } from '../theme';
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

  const logEvent = (actionType: 'call_click' | 'whatsapp_click', buyerId?: string) => {
    apiClient
      .post('/events/sell', {
        actionType,
        categoryId,
        buyerId,
        count: selectedCount,
      })
      .catch(() => {
        // Non-blocking analytics
      });
  };

  const handleCall = async (buyer: BuyerItem) => {
    logEvent('call_click', buyer._id);
    const cleanPhone = buyer.phone.replace(/[^+\d]/g, '');
    const url = `tel:${cleanPhone}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert('Dialer unavailable', `Phone: ${cleanPhone}`);
      return;
    }
    await Linking.openURL(url);
  };

  const displayCount =
    selectedCountLabel ||
    (selectedCount !== undefined
      ? selectedCount === 30
        ? '20-30'
        : String(selectedCount)
      : undefined);

  const handleWhatsapp = async (numberRaw: string, buyerId?: string) => {
    logEvent('whatsapp_click', buyerId);
    const digits = numberRaw.replace(/\D/g, '');
    const text = displayCount
      ? t('interestCountMessage', { count: displayCount, category: categoryLabel })
      : defaultWhatsapp?.defaultMessage ||
        t('interestMessage', { category: categoryLabel });
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
    await Linking.openURL(url).catch(() => {
      Alert.alert('WhatsApp unavailable', `WhatsApp: +${digits}`);
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.title}>{t('selectBuyers')}</Text>
              <Text style={styles.sub}>
                {categoryLabel}
                {displayCount ? ` · ${displayCount} count` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {buyers.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>{t('noBuyers')}</Text>
                {defaultWhatsapp?.number ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: COLORS.whatsapp, marginTop: 12 }]}
                    onPress={() => handleWhatsapp(defaultWhatsapp.number!)}
                  >
                    <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
                    <Text style={styles.actionText}>{t('whatsappBuyer')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              buyers.map((buyer) => (
                <View key={buyer._id} style={styles.buyerCard}>
                  <Text style={styles.buyerName}>{buyer.name}</Text>
                  {buyer.note ? <Text style={styles.buyerNote}>{buyer.note}</Text> : null}
                  <View style={styles.addressRow}>
                    <Ionicons name="location-outline" size={15} color={COLORS.textMuted} />
                    <Text style={styles.addressText}>
                      {t('buyerAddress')}: {buyer.address}
                    </Text>
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: COLORS.call }]}
                      onPress={() => handleCall(buyer)}
                    >
                      <Ionicons name="call" size={16} color="#FFFFFF" />
                      <Text style={styles.actionText}>{t('callBuyer')}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: COLORS.whatsapp }]}
                      onPress={() => handleWhatsapp(buyer.whatsappNumber, buyer._id)}
                    >
                      <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                      <Text style={styles.actionText}>{t('whatsappBuyer')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '82%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  sub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  emptyBox: {
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  buyerCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    backgroundColor: COLORS.surface,
  },
  buyerName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  buyerNote: {
    fontSize: 12,
    color: COLORS.primaryDark,
    marginTop: 2,
    fontWeight: '600',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 8,
  },
  addressText: {
    fontSize: 13,
    color: COLORS.textMuted,
    flex: 1,
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  actionText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
