import { X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient, ApiError } from '../api/client';
import { AuthUser, SupportedLanguage } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  user: AuthUser | null;
  language: SupportedLanguage;
  onAuthSuccess: (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => void;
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
  const [infoMsg, setInfoMsg] = useState('');

  if (!visible) return null;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      const res = await apiClient.post<{
        data: { user: AuthUser; accessToken: string; refreshToken: string };
      }>('/auth/login', { identifier: identifier.trim(), password });
      onAuthSuccess(res.data);
      setPassword('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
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
      onAuthSuccess(res.data);
      setPassword('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetCode = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await apiClient.post('/auth/forgot-password', { email: email.trim() });
      setInfoMsg('Check your email for the 6-digit password reset code.');
      setMode('reset');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await apiClient.post('/auth/reset-password', {
        email: email.trim(),
        otp: otp.trim(),
        newPassword,
      });
      setInfoMsg('Password reset successfully. Please sign in.');
      setMode('login');
      setOtp('');
      setNewPassword('');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Invalid or expired code');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm(t('deleteAccountConfirm'))) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await apiClient.delete('/auth/account');
      await onLogout();
      onClose();
      window.alert('Successfully deleted your account.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to delete account');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 430 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            padding: 16,
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18 }}>
            {user ? user.name : mode === 'register' ? t('signUp') : t('signIn')}
          </h3>
          <button
            type="button"
            className="icon-btn"
            style={{ background: '#f3ede0', color: 'var(--text)' }}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="stack" style={{ padding: 16 }}>
          {errorMsg && (
            <div
              style={{
                background: '#fee2e2',
                color: 'var(--danger)',
                padding: 10,
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div
              style={{
                background: '#dcfce7',
                color: 'var(--success)',
                padding: 10,
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {infoMsg}
            </div>
          )}

          {user ? (
            <div className="stack">
              <div
                style={{
                  background: '#f3ede0',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 14,
                }}
              >
                <div>Name: {user.name}</div>
                {user.email && <div>Email: {user.email}</div>}
                {user.phone && <div>Phone: {user.phone}</div>}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
              >
                {t('signOut')}
              </button>
              {user.role !== 'admin' && (
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={handleDeleteAccount}
                  disabled={busy}
                >
                  {t('deleteAccount')}
                </button>
              )}
            </div>
          ) : mode === 'login' ? (
            <form className="stack" onSubmit={handleLogin}>
              <input
                className="input"
                placeholder={t('emailOrPhone')}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
              <input
                className="input"
                type="password"
                placeholder={t('password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? t('loading') : t('signIn')}
              </button>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <button
                  type="button"
                  style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
                  onClick={() => setMode('forgot')}
                >
                  {t('forgotPassword')}
                </button>
                <button
                  type="button"
                  style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
                  onClick={() => setMode('register')}
                >
                  {t('signUp')}
                </button>
              </div>
            </form>
          ) : mode === 'register' ? (
            <form className="stack" onSubmit={handleRegister}>
              <input
                className="input"
                placeholder={t('fullName')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <input
                className="input"
                type="email"
                placeholder={t('emailOptional')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <input
                className="input"
                placeholder={t('phoneOptional')}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <input
                className="input"
                type="password"
                placeholder={t('password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? t('loading') : t('signUp')}
              </button>
              <button
                type="button"
                style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                onClick={() => setMode('login')}
              >
                {t('signIn')}
              </button>
            </form>
          ) : mode === 'forgot' ? (
            <form className="stack" onSubmit={handleSendResetCode}>
              <input
                className="input"
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {t('sendResetCode')}
              </button>
              <button
                type="button"
                style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                onClick={() => setMode('login')}
              >
                {t('signIn')}
              </button>
            </form>
          ) : (
            <form className="stack" onSubmit={handleResetPassword}>
              <input
                className="input"
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder={t('otpCode')}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                maxLength={6}
                required
              />
              <input
                className="input"
                type="password"
                placeholder={t('newPassword')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {t('resetPassword')}
              </button>
              <button
                type="button"
                style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
                onClick={() => setMode('login')}
              >
                {t('signIn')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
