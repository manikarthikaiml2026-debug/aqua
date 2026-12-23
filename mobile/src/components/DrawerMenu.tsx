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
import { COLORS, FONTS, SHADOW_STRONG } from '../theme';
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
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.list}>
            {isAdmin && onSelectAdminSection ? (
              <View style={styles.adminSection}>
                <Text style={styles.sectionHeader}>{t('adminDashboard')}</Text>
                {(
                  [
                    { key: 'analytics', label: 'Analytics', icon: 'bar-chart-outline' },
                    { key: 'prices', label: 'Count Prices', icon: 'pricetag-outline' },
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
                        size={19}
                        color={active ? COLORS.primary : COLORS.textMuted}
                      />
                      <Text style={[styles.menuLabel, active && styles.menuLabelActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <Text style={[styles.sectionHeader, { marginTop: 12 }]}>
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
                    size={19}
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
              <Ionicons name="person-circle-outline" size={24} color={COLORS.primary} />
              <Text style={styles.accountLabel} numberOfLines={1}>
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
    backgroundColor: 'rgba(8, 39, 68, 0.5)',
  },
  drawer: {
    width: '80%',
    maxWidth: 320,
    backgroundColor: COLORS.card,
    height: '100%',
    justifyContent: 'space-between',
    ...SHADOW_STRONG,
  },
  backdrop: { flex: 1 },
  drawerHeader: {
    backgroundColor: COLORS.primary,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.goldSoft,
    paddingTop: 48,
    paddingBottom: 18,
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  brand: { color: '#FFFFFF', fontSize: 19, fontFamily: FONTS.extraBold, letterSpacing: -0.2 },
  sub: { color: '#CBE7F5', fontSize: 12, fontFamily: FONTS.medium, marginTop: 1 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { padding: 12 },
  adminSection: { marginBottom: 8 },
  sectionHeader: {
    fontSize: 10.5,
    fontFamily: FONTS.extraBold,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  menuItemActive: { backgroundColor: COLORS.primaryLight },
  menuLabel: { fontSize: 14.5, color: COLORS.text, fontFamily: FONTS.semiBold, flex: 1 },
  menuLabelActive: { color: COLORS.primaryDark, fontFamily: FONTS.bold },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    padding: 16,
    backgroundColor: COLORS.surface,
  },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountLabel: { fontSize: 14, fontFamily: FONTS.bold, color: COLORS.text, flex: 1 },
});
