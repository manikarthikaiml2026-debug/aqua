import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { COLORS } from '../theme';
import { AuthUser, StateItem, SupportedLanguage } from '../types';

interface TopBarProps {
  title: string;
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  states?: StateItem[];
  selectedStateCode?: string;
  onSelectState?: (stateCode: string) => void;
  onOpenMenu: () => void;
  onOpenAuth: () => void;
  user: AuthUser | null;
}

export function TopBar({
  title,
  language,
  onSelectLanguage,
  states,
  selectedStateCode,
  onSelectState,
  onOpenMenu,
  onOpenAuth,
  user,
}: TopBarProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={onOpenMenu}
          style={styles.iconBtn}
          accessibilityLabel="Open menu"
        >
          <Ionicons name="menu" size={26} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.titleBox}>
          <Text style={styles.brand} numberOfLines={1}>
            {t('appName')}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {title}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onOpenAuth}
          style={styles.accountPill}
          accessibilityLabel="Account"
        >
          <Ionicons
            name={user ? 'person-circle' : 'person-outline'}
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.accountText} numberOfLines={1}>
            {user ? user.name.split(' ')[0] : t('signIn')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Regional language selector bar at the top */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.langRow}
      >
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = opt.code === language;
          return (
            <TouchableOpacity
              key={opt.code}
              onPress={() => onSelectLanguage(opt.code)}
              style={[styles.langChip, active && styles.langChipActive]}
            >
              <Text style={[styles.langText, active && styles.langTextActive]}>
                {opt.nativeLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* State-wise quick selector bar (AP, KA, TG, TN, KL, etc.) */}
      {states && states.length > 0 && onSelectState && user?.role !== 'admin' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stateRow}
        >
          <Text style={styles.stateLabel}>{t('selectState')}:</Text>
          {states.map((st) => {
            const active = st.code === selectedStateCode;
            return (
              <TouchableOpacity
                key={st.code}
                onPress={() => onSelectState(st.code)}
                style={[styles.stateChip, active && styles.stateChipActive]}
              >
                <Text style={[styles.stateText, active && styles.stateTextActive]}>
                  {st.code} · {st.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.primary,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 12,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  titleBox: {
    flex: 1,
    marginHorizontal: 12,
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: '#CCFBF1',
    fontSize: 12,
    marginTop: 1,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    maxWidth: 115,
  },
  accountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  langRow: {
    gap: 8,
    paddingVertical: 2,
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  langChipActive: {
    backgroundColor: '#FFFFFF',
  },
  langText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  langTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  stateRow: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  stateLabel: {
    color: '#CCFBF1',
    fontSize: 12,
    fontWeight: '700',
  },
  stateChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.16)',
  },
  stateChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  stateText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  stateTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
