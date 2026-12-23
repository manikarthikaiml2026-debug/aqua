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
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 14,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.goldSoft,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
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
    marginBottom: 11,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
  },
  logoFrame: {
    width: 40,
    height: 40,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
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
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    letterSpacing: -0.2,
  },
  subtitle: {
    color: '#CBE7F5',
    fontSize: 12,
    fontFamily: FONTS.medium,
    marginTop: 1,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    maxWidth: 136,
  },
  accountText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONTS.bold,
    flexShrink: 1,
  },
  langRow: {
    gap: 8,
    paddingVertical: 2,
  },
  langChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  langChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  langText: {
    color: '#E0F4FC',
    fontSize: 12,
    fontFamily: FONTS.semiBold,
  },
  langTextActive: {
    color: COLORS.primaryDark,
    fontFamily: FONTS.bold,
  },
});
