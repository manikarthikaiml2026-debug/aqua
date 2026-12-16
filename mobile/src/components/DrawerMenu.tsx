import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getLocalizedText } from '../i18n';
import { COLORS } from '../theme';
import { AuthUser, CategoryItem, SupportedLanguage } from '../types';

export type AdminSection = 'analytics' | 'prices' | 'buyers' | 'settings';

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
  const isAdmin = user?.role === 'admin';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.drawer}>
          <View style={styles.drawerHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={require('../../assets/logo.jpg')} style={styles.logo} />
              <View>
                <Text style={styles.brand}>{t('appName')}</Text>
                <Text style={styles.sub}>{t('menuCategories')}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.list}>
            {isAdmin && onSelectAdminSection ? (
              <View style={styles.adminSection}>
                <Text style={styles.sectionHeader}>{t('adminDashboard')}</Text>
                {(
                  [
                    { key: 'analytics', label: 'Analytics', icon: 'bar-chart-outline' },
                    { key: 'prices', label: 'State Prices', icon: 'pricetag-outline' },
                    { key: 'buyers', label: 'Buyers', icon: 'people-outline' },
                    { key: 'settings', label: 'Settings', icon: 'settings-outline' },
                  ] as const
                ).map((item) => {
                  const active = activeAdminSection === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.menuItem, active && styles.menuItemActive]}
                      onPress={() => {
                        onSelectAdminSection(item.key);
                        onClose();
                      }}
                    >
                      <Ionicons
                        name={item.icon}
                        size={20}
                        color={active ? COLORS.primary : COLORS.textMuted}
                      />
                      <Text style={[styles.menuLabel, active && styles.menuLabelActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <Text style={[styles.sectionHeader, { marginTop: 10 }]}>
                  {t('menuCategories')}
                </Text>
              </View>
            ) : null}

            {categories.map((cat) => {
              const active = cat._id === selectedCategoryId;
              const iconName =
                cat.type === 'calculator'
                  ? 'calculator-outline'
                  : cat.type === 'buyers'
                    ? 'people-outline'
                    : 'pricetag-outline';

              return (
                <TouchableOpacity
                  key={cat._id}
                  style={[styles.menuItem, active && styles.menuItemActive]}
                  onPress={() => {
                    onSelectCategory(cat);
                    onClose();
                  }}
                >
                  <Ionicons
                    name={iconName}
                    size={20}
                    color={active ? COLORS.primary : COLORS.textMuted}
                  />
                  <Text style={[styles.menuLabel, active && styles.menuLabelActive]}>
                    {getLocalizedText(cat.name, language)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.accountRow}
              onPress={() => {
                onClose();
                onOpenAuth();
              }}
            >
              <Ionicons name="person-circle-outline" size={22} color={COLORS.primary} />
              <Text style={styles.accountLabel}>
                {user ? `${user.name} (${t('adminDashboard')})` : t('signIn')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawer: {
    width: '78%',
    maxWidth: 320,
    backgroundColor: COLORS.card,
    height: '100%',
    justifyContent: 'space-between',
  },
  backdrop: {
    flex: 1,
  },
  drawerHeader: {
    backgroundColor: COLORS.primary,
    borderBottomWidth: 2,
    borderBottomColor: '#38BDF8',
    paddingTop: 48,
    paddingBottom: 18,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
  },
  brand: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  sub: {
    color: '#E0F4FC',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  list: {
    padding: 12,
  },
  adminSection: {
    marginBottom: 8,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  menuItemActive: {
    backgroundColor: COLORS.primaryLight,
  },
  menuLabel: {
    fontSize: 15,
    color: COLORS.text,
    fontWeight: '500',
    flex: 1,
  },
  menuLabelActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 16,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
});
