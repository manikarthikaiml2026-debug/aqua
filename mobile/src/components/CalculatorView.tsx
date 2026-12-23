import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, CURRENCY_FONT, FONTS, formatINR, SHADOW } from '../theme';
import { FadeInView } from './Motion';

export function CalculatorView() {
  const { t } = useTranslation();
  const [totalKg, setTotalKg] = useState('1000');
  const [ratePerKg, setRatePerKg] = useState('375');
  const [count, setCount] = useState('50');
  const [totalFeedKg, setTotalFeedKg] = useState('1350');

  const kg = Number(totalKg) || 0;
  const rate = Number(ratePerKg) || 0;
  const cnt = Number(count) || 0;
  const feed = Number(totalFeedKg) || 0;

  const estimatedValue = Math.round(kg * rate);
  const avgWeightGrams = cnt > 0 ? (1000 / cnt).toFixed(1) : '0';
  const fcr = kg > 0 ? (feed / kg).toFixed(2) : '0.00';

  const inputProps = {
    placeholderTextColor: '#64748B',
    selectionColor: COLORS.accent,
    cursorColor: COLORS.accent,
    underlineColorAndroid: 'transparent' as const,
  };

  return (
    <FadeInView delay={20}>
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBadge}>
          <Ionicons name="calculator-outline" size={18} color={COLORS.primary} />
        </View>
        <Text style={styles.heading}>{t('calculatorTitle')}</Text>
      </View>

      <View style={styles.fieldGrid}>
        <View style={styles.field}>
          <Text style={styles.label}>{t('totalKg')}</Text>
          <TextInput
            {...inputProps}
            style={styles.input}
            keyboardType="numeric"
            value={totalKg}
            onChangeText={setTotalKg}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('ratePerKg')}</Text>
          <TextInput
            {...inputProps}
            style={styles.input}
            keyboardType="numeric"
            value={ratePerKg}
            onChangeText={setRatePerKg}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('shrimpCount')}</Text>
          <TextInput
            {...inputProps}
            style={styles.input}
            keyboardType="numeric"
            value={count}
            onChangeText={setCount}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t('totalFeedKg')}</Text>
          <TextInput
            {...inputProps}
            style={styles.input}
            keyboardType="numeric"
            value={totalFeedKg}
            onChangeText={setTotalFeedKg}
          />
        </View>
      </View>

      <View style={styles.resultsBox}>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>{t('estimatedValue')}</Text>
          <Text style={styles.resultValueHero}>
            {formatINR(estimatedValue.toLocaleString('en-IN'))}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>{t('avgBodyWeight')}</Text>
          <Text style={styles.resultValue}>{avgWeightGrams} g</Text>
        </View>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>{t('fcrResult')}</Text>
          <Text style={styles.resultValue}>{fcr}</Text>
        </View>
      </View>
    </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
    ...SHADOW,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 17,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    flexShrink: 1,
    letterSpacing: -0.2,
  },
  fieldGrid: { gap: 12 },
  field: { gap: 5 },
  label: {
    fontSize: 12.5,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
  },
  input: {
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: FONTS.semiBold,
    color: COLORS.text,
    backgroundColor: '#FFFFFF',
  },
  resultsBox: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  resultLabel: {
    fontSize: 13,
    color: '#CBE7F5',
    fontFamily: FONTS.semiBold,
    flexShrink: 1,
  },
  resultValueHero: {
    fontSize: 20,
    color: '#FFFFFF',
    fontWeight: '800',
    fontFamily: CURRENCY_FONT,
  },
  resultValue: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
  },
});
