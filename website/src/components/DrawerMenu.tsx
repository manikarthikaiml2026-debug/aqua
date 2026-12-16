import { BarChart3, Calculator, PeopleIcon, Settings, Tag, UserCircle, X } from './Icons';
import { useTranslation } from 'react-i18next';
import { getLocalizedText } from '../i18n';
import { AdminSection, AuthUser, CategoryItem, SupportedLanguage } from '../types';

interface DrawerMenuProps {
  visible: boolean;
  onClose: () => void;
  categories: CategoryItem[];
  selectedCategoryId: string | null;
  onSelectCategory: (cat: CategoryItem) => void;
  language: SupportedLanguage;
  user: AuthUser | null;
  activeAdminSection?: AdminSection;
  onSelectAdminSection?: (section: AdminSection) => void;
  onOpenAuth: () => void;
}

export function DrawerMenu({
  visible,
  onClose,
  categories,
  selectedCategoryId,
  onSelectCategory,
  language,
  user,
  activeAdminSection,
  onSelectAdminSection,
  onOpenAuth,
}: DrawerMenuProps) {
  const { t } = useTranslation();
  if (!visible) return null;

  const isAdmin = user?.role === 'admin';

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div>
          <div
            style={{
              background: 'linear-gradient(135deg, #082744 0%, #0d3b66 55%, #0284c7 100%)',
              color: '#ffffff',
              padding: '22px 18px',
              borderBottom: '2px solid #38bdf8',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src="/logo.jpg"
                alt={t('appName')}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  objectFit: 'cover',
                  background: '#ffffff',
                  border: '1.5px solid rgba(255, 255, 255, 0.45)',
                  flexShrink: 0,
                }}
              />
              <div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{t('appName')}</div>
                <div style={{ fontSize: 12, color: '#e0f4fc' }}>{t('menuCategories')}</div>
              </div>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu">
              <X size={20} />
            </button>
          </div>

          <div style={{ padding: 12, overflowY: 'auto', maxHeight: 'calc(100vh - 150px)' }}>
            {isAdmin && onSelectAdminSection && (
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    padding: '4px 10px',
                  }}
                >
                  {t('adminDashboard')}
                </div>
                {(
                  [
                    { key: 'analytics', label: 'Analytics', Icon: BarChart3 },
                    { key: 'prices', label: 'Count Prices', Icon: Tag },
                    { key: 'buyers', label: 'Buyers', Icon: PeopleIcon },
                    { key: 'settings', label: 'Settings', Icon: Settings },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = activeAdminSection === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onSelectAdminSection(key);
                        onClose();
                      }}
                      style={{
                        width: '100%',
                        border: 'none',
                        background: active ? 'var(--primary-light)' : 'transparent',
                        color: active ? 'var(--primary-dark)' : 'var(--text)',
                        fontWeight: active ? 700 : 500,
                        padding: '12px',
                        borderRadius: 10,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        cursor: 'pointer',
                        marginBottom: 4,
                        textAlign: 'left',
                      }}
                    >
                      <Icon size={18} />
                      <span>{label}</span>
                    </button>
                  );
                })}

                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    padding: '10px 10px 4px',
                  }}
                >
                  {t('menuCategories')}
                </div>
              </div>
            )}

            {categories.map((cat) => {
              const active = cat._id === selectedCategoryId;
              const Icon =
                cat.type === 'calculator'
                  ? Calculator
                  : cat.type === 'buyers'
                    ? PeopleIcon
                    : Tag;

              return (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: active ? 'var(--primary-light)' : 'transparent',
                    color: active ? 'var(--primary-dark)' : 'var(--text)',
                    fontWeight: active ? 700 : 500,
                    padding: '12px',
                    borderRadius: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                    marginBottom: 4,
                    textAlign: 'left',
                  }}
                >
                  <Icon size={18} />
                  <span>{getLocalizedText(cat.name, language)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', padding: 16 }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            style={{
              width: '100%',
              border: 'none',
              background: 'transparent',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 14,
              fontWeight: 600,
              color: 'var(--text)',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <UserCircle size={20} />
            <span>
              {user ? `${user.name} (${t('adminDashboard')})` : t('signIn')}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}
