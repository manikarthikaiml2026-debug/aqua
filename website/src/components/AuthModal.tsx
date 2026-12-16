import { X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient, ApiError } from '../api/client';
import { AuthUser } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onAuthSuccess: (payload: {
    user: AuthUser;
    accessToken: string;
    refreshToken: string;
  }) => void;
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

  if (!visible) return null;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            padding: 16,
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18 }}>{user ? user.name : t('signIn')}</h3>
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
            </div>
          ) : (
            <form className="stack" onSubmit={handleLogin}>
              <input
                className="input"
                type="email"
                placeholder={t('emailLabel')}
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
