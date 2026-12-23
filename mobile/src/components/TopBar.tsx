import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { COLORS, FONTS, LAYOUT, SHADOW_STRONG } from '../theme';
import { AuthUser, SupportedLanguage } from '../types';
import { ScalePressable } from './Motion';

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
    <View style={styles.outer}>
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          <ScalePressable
            onPress={onOpenMenu}
            style={styles.iconBtn}
            accessibilityLabel="Open menu"
            scaleTo={0.92}
          >
            <Ionicons name="menu" size={22} color="#FFFFFF" />
          </ScalePressable>

          <View style={styles.titleRow}>
            <View style={styles.logoFrame}>
              <Image source={require('../../assets/logo.jpg')} style={styles.logo} />
            </View>
            <View style={styles.titleBox}>
              <Text style={styles.brand} numberOfLines={1}>
                {t('appName')}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {title}
              </Text>
            </View>
          </View>

          <ScalePressable
            onPress={onOpenAuth}
            style={styles.accountPill}
            accessibilityLabel="Account"
            scaleTo={0.94}
          >
            <Ionicons
              name={user ? 'person-circle' : 'person-outline'}
              size={18}
              color="#FFFFFF"
            />
            <Text style={styles.accountText} numberOfLines={1}>
              {user ? user.name.split(' ')[0] : t('signIn')}
            </Text>
          </ScalePressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.langRow}
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = opt.code === language;
            return (
              <ScalePressable
                key={opt.code}
                onPress={() => onSelectLanguage(opt.code)}
                style={[styles.langChip, active && styles.langChipActive]}
                scaleTo={0.94}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>
                  {opt.nativeLabel}
                </Text>
              </ScalePressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: COLORS.primary,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.goldSoft,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    alignItems: 'center',
    ...SHADOW_STRONG,
  },
  inner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
  },
  logoFrame: {
    width: 34,
    height: 34,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  titleBox: {
    flex: 1,
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontFamily: FONTS.bold,
    letterSpacing: -0.1,
  },
  subtitle: {
    color: '#CBE7F5',
    fontSize: 11,
    fontFamily: FONTS.medium,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    maxWidth: 120,
  },
  accountText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontFamily: FONTS.semiBold,
    flexShrink: 1,
  },
  langRow: {
    gap: 6,
    paddingVertical: 1,
  },
  langChip: {
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  langChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  langText: {
    color: '#E0F4FC',
    fontSize: 11,
    fontFamily: FONTS.semiBold,
  },
  langTextActive: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.bold,
  },
});
