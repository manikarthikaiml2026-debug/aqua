import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient, ApiError } from '../api/client';
import { COLORS } from '../theme';
import { AuthUser, SupportedLanguage } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  user: AuthUser | null;
  language: SupportedLanguage;
  onAuthSuccess: (payload: { user: AuthUser; accessToken: string; refreshToken: string }) => Promise<void>;
  onLogout: () => Promise<void>;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthModal({
  visible,
  onClose,
  user,
  language,
  onAuthSuccess,
  onLogout,
}: AuthModalProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiClient.post<{
        data: { user: AuthUser; accessToken: string; refreshToken: string };
      }>('/auth/login', { identifier: identifier.trim(), password });
      await onAuthSuccess(res.data);
      setPassword('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiClient.post<{
        data: { user: AuthUser; accessToken: string; refreshToken: string };
      }>('/auth/register', {
        name: name.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        password,
        language,
      });
      await onAuthSuccess(res.data);
      setPassword('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetCode = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await apiClient.post('/auth/forgot-password', { email: email.trim() });
      Alert.alert('Email Sent', 'Check your email for the 6-digit password reset code.');
      setMode('reset');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await apiClient.post('/auth/reset-password', {
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      Alert.alert('Success', 'Password reset successfully. Please sign in.');
      setMode('login');
      setOtp('');
      setNewPassword('');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Invalid or expired code');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(t('deleteAccount'), t('deleteAccountConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteAccount'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await apiClient.delete('/auth/account');
            await onLogout();
            onClose();
            Alert.alert('Account Deleted', 'Successfully deleted your account.');
          } catch (err) {
            setErrorMsg(err instanceof ApiError ? err.message : 'Unable to delete account');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {user ? user.name : mode === 'register' ? t('signUp') : t('signIn')}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            {user ? (
              <View style={{ gap: 12 }}>
                <View style={styles.profileBox}>
                  <Text style={styles.profileLine}>Name: {user.name}</Text>
                  {user.email ? <Text style={styles.profileLine}>Email: {user.email}</Text> : null}
                  {user.phone ? <Text style={styles.profileLine}>Phone: {user.phone}</Text> : null}
                </View>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={async () => {
                    await onLogout();
                    onClose();
                  }}
                >
                  <Text style={styles.primaryBtnText}>{t('signOut')}</Text>
                </TouchableOpacity>

                {user.role !== 'admin' && (
                  <TouchableOpacity style={styles.dangerBtn} onPress={handleDeleteAccount}>
                    <Text style={styles.dangerBtnText}>{t('deleteAccount')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : mode === 'login' ? (
              <View style={{ gap: 12 }}>
                <TextInput
                  style={styles.input}
                  placeholder={t('emailOrPhone')}
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('password')}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin} disabled={busy}>
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('signIn')}</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.linkRow}>
                  <TouchableOpacity onPress={() => setMode('forgot')}>
                    <Text style={styles.link}>{t('forgotPassword')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setMode('register')}>
                    <Text style={styles.link}>{t('signUp')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : mode === 'register' ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  style={styles.input}
                  placeholder={t('fullName')}
                  value={name}
                  onChangeText={setName}
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('emailOptional')}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('phoneOptional')}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('password')}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleRegister} disabled={busy}>
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('signUp')}</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMode('login')}>
                  <Text style={styles.link}>{t('signIn')}</Text>
                </TouchableOpacity>
              </View>
            ) : mode === 'forgot' ? (
              <View style={{ gap: 12 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleSendResetCode}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('sendResetCode')}</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMode('login')}>
                  <Text style={styles.link}>{t('signIn')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('otpCode')}
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('newPassword')}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleResetPassword}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('resetPassword')}</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMode('login')}>
                  <Text style={styles.link}>{t('signIn')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    maxHeight: '85%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  body: {
    padding: 16,
  },
  errorText: {
    color: COLORS.danger,
    backgroundColor: '#FEE2E2',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: COLORS.surface,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  dangerBtn: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  dangerBtnText: {
    color: COLORS.danger,
    fontWeight: '700',
    fontSize: 14,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  link: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: 13,
  },
  profileBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  profileLine: {
    fontSize: 14,
    color: COLORS.text,
  },
});
