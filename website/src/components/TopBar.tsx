import { Menu, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { AuthUser, SupportedLanguage } from '../types';

interface TopBarProps {
  title: string;
  language: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  onOpenMenu: () => void;
  onOpenAuth: () => void;
  user: AuthUser | null;
}

export function TopBar({
  title,
  language,
  onSelectLanguage,
  onOpenMenu,
  onOpenAuth,
  user,
}: TopBarProps) {
  const { t } = useTranslation();

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-row">
          <button type="button" className="icon-btn" onClick={onOpenMenu} aria-label="Open menu">
            <Menu size={22} />
          </button>

          <div className="brand-box">
            <h1 className="brand-title">
              {t('appName')} · {t('karnatakaLabel')}
            </h1>
            <p className="brand-subtitle">{title}</p>
          </div>

          <button type="button" className="account-pill" onClick={onOpenAuth}>
            <User size={16} />
            <span>{user ? user.name.split(' ')[0] : t('signIn')}</span>
          </button>
        </div>

        <div className="chip-scroll">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => onSelectLanguage(opt.code)}
              className={`lang-chip ${opt.code === language ? 'active' : ''}`}
            >
              {opt.nativeLabel}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
