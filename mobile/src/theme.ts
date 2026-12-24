import { Platform, ViewStyle } from 'react-native';

/**
 * Plus Jakarta Sans font families loaded in App.tsx via expo-font.
 * Keep CURRENCY_FONT for INR (₹) rendering safety on Android.
 */
export const FONTS = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
  display: 'PlayfairDisplay_700Bold',
} as const;

export const CURRENCY_FONT = Platform.OS === 'android' ? 'sans-serif' : undefined;

export function formatINR(amount: number | string): string {
  return `\u20B9 ${amount}`;
}

export const COLORS = {
  midnight: '#05162B',
  primary: '#0B2545',
  primaryMid: '#133B6B',
  primaryDark: '#071A30',
  primaryLight: '#EFF4FA',
  accent: '#047857',
  accentSoft: '#ECFDF5',
  ivory: '#FFFDF7',
  gold: '#B45309',
  goldMetallic: '#D4AF37',
  goldBright: '#F59E0B',
  goldHighlight: '#FDE68A',
  goldBg: '#FEF3C7',
  goldBorder: '#FCD34D',
  goldSoft: '#D4AF37',
  whatsapp: '#047857',
  call: '#0B2545',
  bg: '#F4F6F9',
  card: '#FFFFFF',
  surface: '#F7F9FC',
  inputBg: '#FFFFFF',
  text: '#0B2545',
  textSecondary: '#1E3A5F',
  textMuted: '#52657A',
  border: '#DAE3EC',
  divider: '#ECF0F5',
  success: '#059669',
  successBg: '#ECFDF5',
  successBorder: '#A7F3D0',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  neutralBg: '#F1F5F9',
};

export const SHADOW: ViewStyle =
  Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#07223B',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 14,
    },
    android: {
      elevation: 2,
    },
    web: {
      boxShadow: '0 4px 16px rgba(7, 34, 59, 0.06), 0 1px 3px rgba(7, 34, 59, 0.04)',
    } as ViewStyle,
    default: {},
  }) ?? {};

export const SHADOW_STRONG: ViewStyle =
  Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#07223B',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.14,
      shadowRadius: 20,
    },
    android: {
      elevation: 5,
    },
    web: {
      boxShadow: '0 10px 28px rgba(7, 34, 59, 0.14), 0 2px 6px rgba(7, 34, 59, 0.06)',
    } as ViewStyle,
    default: {},
  }) ?? {};

export const LAYOUT = {
  maxWidth: 720,
};
