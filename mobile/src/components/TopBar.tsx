import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { COLORS } from '../theme';
import { AuthUser, SupportedLanguage } from '../types';

interface TopBarProps {
  title: string;
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  onOpenMenu: () => void;
  onOpenAuth: () => void;
  user: AuthUser | null;
}

export function TopBar({
  title,
  language,
  onSelectLanguage,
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

        <View style={styles.titleRow}>
          <Image source={require('../../assets/logo.jpg')} style={styles.logo} />
          <View style={styles.titleBox}>
            <Text style={styles.brand} numberOfLines={1}>
              {t('appName')}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {title}
            </Text>
          </View>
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

      {/* Regional language selector: English, Telugu, Kannada */}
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.primary,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#38BDF8',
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
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  titleBox: {
    flex: 1,
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    color: '#E0F4FC',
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
    maxWidth: 125,
  },
  accountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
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
    color: '#E0F4FC',
    fontSize: 12,
    fontWeight: '600',
  },
  langTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
});
