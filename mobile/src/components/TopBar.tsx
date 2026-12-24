import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { COLORS, FONTS, LAYOUT, SHADOW_STRONG } from '../theme';
import { AuthUser, SupportedLanguage } from '../types';
import { GoldShimmerLine, ScalePressable } from './Motion';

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
    <View style={styles.outerWrap}>
      {/* Midnight-to-Royal-Navy Gradient Background */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="royalHeaderGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#041122" stopOpacity="1" />
              <Stop offset="0.52" stopColor="#0B2545" stopOpacity="1" />
              <Stop offset="1" stopColor="#143D6E" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#royalHeaderGrad)" />
        </Svg>
      </View>

      <View style={styles.contentPad}>
        <View style={styles.inner}>
          <View style={styles.headerRow}>
            <ScalePressable
              onPress={onOpenMenu}
              style={styles.iconBtn}
              accessibilityLabel="Open menu"
              scaleTo={0.92}
            >
              <Ionicons name="menu" size={21} color="#FDE68A" />
            </ScalePressable>

            <View style={styles.titleRow}>
              <View style={styles.logoHalo}>
                <View style={styles.logoFrame}>
                  <Image source={require('../../assets/logo.jpg')} style={styles.logo} />
                </View>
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
                size={17}
                color="#FDE68A"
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

      {/* Animated metallic gold crest rule */}
      <GoldShimmerLine height={2.5} />
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    backgroundColor: COLORS.midnight,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    overflow: 'hidden',
    ...SHADOW_STRONG,
  },
  contentPad: {
    paddingTop: 9,
    paddingBottom: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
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
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.28)',
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginHorizontal: 10,
  },
  logoHalo: {
    padding: 1.5,
    borderRadius: 11,
    backgroundColor: 'rgba(212,175,55,0.55)',
  },
  logoFrame: {
    width: 34,
    height: 34,
    borderRadius: 9.5,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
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
    fontSize: 17.5,
    fontFamily: FONTS.display,
    letterSpacing: 0.25,
  },
  subtitle: {
    color: '#FDE68A',
    fontSize: 10.5,
    fontFamily: FONTS.semiBold,
    letterSpacing: 0.2,
    marginTop: -1,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(253,230,138,0.32)',
    maxWidth: 120,
  },
  accountText: {
    color: '#FEF9C3',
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
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  langChipActive: {
    backgroundColor: '#FDE68A',
    borderColor: '#F59E0B',
  },
  langText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontFamily: FONTS.semiBold,
  },
  langTextActive: {
    color: '#0B2545',
    fontFamily: FONTS.bold,
  },
});
