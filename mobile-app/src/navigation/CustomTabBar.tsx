import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Pressable } from 'react-native';
import { colors, fonts, radius } from '../theme';
import Icon, { IconName } from '../components/Icon';
import { IconButton } from '../components/ui';

interface Props {
  roles: string[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  username?: string;
  onLogout: () => void;
  onAddProduct: () => void;
  onEditProduct: () => void;
  onManageTables: () => void;
  isAdmin: boolean;
  onNotifications: () => void;
  onManageUsers: () => void;
}

const TAB_INFO: Record<string, { label: string; icon: IconName }> = {
  Serveur: { label: 'Service', icon: 'service' },
  Cuisine: { label: 'Cuisine', icon: 'chef' },
};

// Barre du haut : onglets Service / Cuisine et menu
const CustomTabBar: React.FC<Props> = ({
  roles, activeTab, onTabChange, username, onLogout, onAddProduct, onEditProduct, onManageTables,
  isAdmin, onManageUsers, onNotifications,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const tabs = [
    ...(roles.includes('serveur') ? ['Serveur'] : []),
    ...(roles.includes('cuisine') ? ['Cuisine'] : []),
  ];

  const handleAction = (action: () => void) => {
    setMenuOpen(false);
    setTimeout(action, 200);
  };

  const MenuItem = ({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) => (
    <TouchableOpacity style={styles.menuItem} onPress={() => handleAction(onPress)} accessibilityRole="button">
      <View style={[styles.menuIcon, danger && { backgroundColor: colors.dangerLight }]}>
        <Icon name={icon} size={19} color={danger ? colors.danger : colors.ink} />
      </View>
      <Text style={[styles.menuLabel, danger && { color: colors.danger }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <View style={styles.container}>
        <View style={styles.segment} accessibilityRole="tablist">
          {tabs.map(tab => {
            const focused = activeTab === tab;
            const info = TAB_INFO[tab];
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.segmentItem, focused && styles.segmentItemActive]}
                onPress={() => onTabChange(tab)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
              >
                <Icon name={info.icon} size={18} color={focused ? colors.ink : 'rgba(255,255,255,0.8)'} />
                <Text style={[styles.segmentText, focused && styles.segmentTextActive]}>{info.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <IconButton icon="more" label="Menu" dark onPress={() => setMenuOpen(true)} />
      </View>
      <View style={styles.line} />

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menu} onPress={() => {}}>
            <View style={styles.menuHeader}>
              <View style={styles.avatar}><Icon name="user" size={22} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuName} numberOfLines={1}>{username ?? 'Menu'}</Text>
                {isAdmin && <Text style={styles.menuRole}>Gérant</Text>}
              </View>
            </View>

            {isAdmin && (
              <>
                <Text style={styles.menuSection}>Gestion</Text>
                <MenuItem icon="plus" label="Ajouter un produit" onPress={onAddProduct} />
                <MenuItem icon="box" label="Modifier un produit" onPress={onEditProduct} />
                <MenuItem icon="table" label="Gérer les tables" onPress={onManageTables} />
                <MenuItem icon="users" label="Gérer les comptes" onPress={onManageUsers} />
              </>
            )}

            <Text style={styles.menuSection}>Ce téléphone</Text>
            <MenuItem icon="bell" label="Notifications" onPress={onNotifications} />

            <View style={styles.divider} />
            <MenuItem icon="logout" label="Se déconnecter" onPress={onLogout} danger />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: radius.md,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    height: 40,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  segmentItemActive: { backgroundColor: '#FFFFFF' },
  segmentText: { fontFamily: fonts.semibold, fontSize: 15, color: 'rgba(255,255,255,0.8)' },
  segmentTextActive: { color: colors.ink },
  line: { height: 4, backgroundColor: colors.tile },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,40,90,0.35)', alignItems: 'flex-end' },
  menu: {
    width: 300,
    maxWidth: '86%',
    height: '100%',
    backgroundColor: colors.sand,
    paddingTop: 56,
    paddingHorizontal: 16,
  },
  menuHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  menuName: { fontFamily: fonts.title, fontSize: 24, color: colors.ink },
  menuRole: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primary, letterSpacing: 1.5, textTransform: 'uppercase' },
  menuSection: {
    fontFamily: fonts.semibold, fontSize: 12, color: colors.muted, letterSpacing: 1.5,
    textTransform: 'uppercase', marginTop: 16, marginBottom: 6,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  menuIcon: {
    width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.sandDeep,
    alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
});

export default CustomTabBar;
