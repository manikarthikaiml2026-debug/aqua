import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient, ApiError } from '../api/client';
import { COLORS, FONTS, SHADOW_STRONG } from '../theme';
import { FadeInView, ScalePressable } from './Motion';
import { AuthUser } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onAuthSuccess: (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AuthModal({
  visible,
  onClose,
  user,
  onAuthSuccess,
  onLogout,
}: AuthModalProps) {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiClient.post<{
        data: { user: AuthUser; accessToken: string; refreshToken: string };
      }>('/auth/login', { identifier: identifier.trim(), password });
      await onAuthSuccess(res.data);
      setPassword('');
      setShowPassword(false);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FadeInView offset={18} duration={260} style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerBrand}>
              <Image source={require('../../assets/logo.jpg')} style={styles.logo} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{user ? user.name : t('signIn')}</Text>
                <Text style={styles.subtitle}>
                  {user ? t('adminDashboard') : t('signInSubtitle')}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {user ? (
              <View style={{ gap: 14 }}>
                <View style={styles.profileBox}>
                  <View style={styles.profileRow}>
                    <Ionicons name="person-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.profileLabel}>Name</Text>
                    <Text style={styles.profileValue}>{user.name}</Text>
                  </View>
                  {user.email ? (
                    <View style={[styles.profileRow, styles.profileRowBorder]}>
                      <Ionicons name="mail-outline" size={16} color={COLORS.primary} />
                      <Text style={styles.profileLabel}>{t('emailLabel')}</Text>
                      <Text style={styles.profileValue} numberOfLines={1}>
                        {user.email}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={styles.logoutBtn}
                  onPress={async () => {
                    await onLogout();
                    onClose();
                  }}
                >
                  <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{t('signOut')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 14 }}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('emailLabel')}</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} />
                    <TextInput
                      style={styles.input}
                      placeholder={t('emailPlaceholder')}
                      placeholderTextColor="#64748B"
                      selectionColor={COLORS.accent}
                      cursorColor={COLORS.accent}
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      underlineColorAndroid="transparent"
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{t('password')}</Text>
                  <View style={styles.inputWrap}>
                    <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} />
                    <TextInput
                      style={styles.input}
                      placeholder={t('passwordPlaceholder')}
                      placeholderTextColor="#64748B"
                      selectionColor={COLORS.accent}
                      cursorColor={COLORS.accent}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      underlineColorAndroid="transparent"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((prev) => !prev)}
                      style={styles.eyeBtn}
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={19}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScalePressable
                  style={[styles.primaryBtn, busy && { opacity: 0.7 }]}
                  onPress={handleLogin}
                  disabled={busy}
                  scaleTo={0.97}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>{t('signIn')}</Text>
                    </>
                  )}
                </ScalePressable>
              </View>
            )}
          </View>
        </FadeInView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 39, 68, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOW_STRONG,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
  },
  headerBrand: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 8,
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  title: {
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 20,
    backgroundColor: COLORS.card,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontFamily: FONTS.bold,
    color: COLORS.textSecondary,
    letterSpacing: 0.2,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    minHeight: 48,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: FONTS.medium,
    color: COLORS.text,
    paddingVertical: 10,
    backgroundColor: 'transparent',
  },
  eyeBtn: {
    padding: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    ...SHADOW_STRONG,
  },
  logoutBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.danger,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  profileBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  profileRowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
  },
  profileLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    width: 52,
  },
  profileValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'right',
  },
});
