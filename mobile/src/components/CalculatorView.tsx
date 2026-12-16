import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, CURRENCY_FONT, formatINR } from '../theme';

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

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>{t('calculatorTitle')}</Text>

      <View style={styles.field}>
        <Text style={styles.label}>{t('totalKg')}</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={totalKg}
          onChangeText={setTotalKg}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('ratePerKg')}</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={ratePerKg}
          onChangeText={setRatePerKg}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('shrimpCount')}</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={count}
          onChangeText={setCount}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('totalFeedKg')}</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={totalFeedKg}
          onChangeText={setTotalFeedKg}
        />
      </View>

      <View style={styles.resultsBox}>
        <View style={styles.resultRow}>
          <Text style={styles.resultLabel}>{t('estimatedValue')}</Text>
          <Text style={styles.resultValue}>{formatINR(estimatedValue.toLocaleString('en-IN'))}</Text>
        </View>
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
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  field: {
    gap: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: COLORS.surface,
  },
  resultsBox: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    marginTop: 4,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  resultLabel: {
    fontSize: 13,
    color: COLORS.primaryDark,
    fontWeight: '600',
    flexShrink: 1,
  },
  resultValue: {
    fontSize: 16,
    color: COLORS.primaryDark,
    fontWeight: '700',
    fontFamily: CURRENCY_FONT,
  },
});
