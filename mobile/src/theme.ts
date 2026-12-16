import { Platform } from 'react-native';

export const CURRENCY_FONT = Platform.OS === 'android' ? 'sans-serif' : undefined;

export function formatINR(amount: number | string): string {
  return `\u20B9 ${amount}`;
}

export const COLORS = {
  primary: '#0D3B66',
  primaryDark: '#082744',
  primaryLight: '#E0F4FC',
  accent: '#0284C7',
  goldSoft: '#38BDF8',
  whatsapp: '#15803D',
  call: '#0D3B66',
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surface: '#F4FAFE',
  text: '#0A2540',
  textMuted: '#476682',
  border: '#CBE7F5',
  success: '#15803D',
  danger: '#DC2626',
  warning: '#D97706',
};
