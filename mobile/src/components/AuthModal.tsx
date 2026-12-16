import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiClient, ApiError } from '../api/client';
import { COLORS } from '../theme';
import { AuthUser } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onAuthSuccess: (payload: { user: AuthUser; accessToken: string; refreshToken: string }) => Promise<void>;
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

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{user ? user.name : t('signIn')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            {user ? (
              <View style={{ gap: 12 }}>
                <View style={styles.profileBox}>
                  <Text style={styles.profileLine}>Name: {user.name}</Text>
                  {user.email ? <Text style={styles.profileLine}>Email: {user.email}</Text> : null}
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
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                <TextInput
                  style={styles.input}
                  placeholder={t('emailLabel')}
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
              </View>
            )}
          </View>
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
  title: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  body: { padding: 16 },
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
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  profileBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  profileLine: { fontSize: 14, color: COLORS.text },
});
