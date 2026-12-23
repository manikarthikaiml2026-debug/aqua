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
} as const;

export const CURRENCY_FONT = Platform.OS === 'android' ? 'sans-serif' : FONTS.bold;

export function formatINR(amount: number | string): string {
  return `\u20B9 ${amount}`;
}

export const COLORS = {
  primary: '#0D3B66',
  primaryMid: '#124D82',
  primaryDark: '#07223B',
  primaryLight: '#E8F4FC',
  accent: '#0284C7',
  accentSoft: '#E0F2FE',
  goldSoft: '#38BDF8',
  whatsapp: '#15803D',
  call: '#0D3B66',
  bg: '#EFF4F9',
  card: '#FFFFFF',
  surface: '#F5F9FC',
  inputBg: '#FFFFFF',
  text: '#092138',
  textSecondary: '#304C66',
  textMuted: '#5C7691',
  border: '#D8E5F0',
  divider: '#EBF1F7',
  success: '#15803D',
  successBg: '#ECFDF3',
  successBorder: '#BBF7D0',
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
