import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Pressable } from 'react-native';
import { colors, fonts } from '../theme';
import { Frise } from '../components/Zellige';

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

const CustomTabBar: React.FC<Props> = ({
  roles, activeTab, onTabChange, username, onLogout, onAddProduct, onEditProduct, onManageTables,
  isAdmin, onManageUsers, onNotifications,
}) => {
  const isDualRole = roles.includes('serveur') && roles.includes('cuisine');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const getRoleLabel = (tab: string) =>
    tab === 'Serveur' ? '🛎️ Service' : '🍲 Cuisine';

  const tabs = [
    ...(roles.includes('serveur') ? ['Serveur'] : []),
    ...(roles.includes('cuisine') ? ['Cuisine'] : []),
  ];

  const handleAction = (action: () => void) => {
    setSidebarOpen(false);
    setTimeout(action, 200);
  };

  return (
    <>
      <View style={styles.container}>
        {/* Tabs de rôle (gauche) */}
        <View style={styles.tabs}>
          {tabs.map((tab) => {
            const isFocused = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.tab,
                  isFocused && styles.tabActive,
                  !isDualRole && styles.tabSingle,
                ]}
                onPress={() => isDualRole && onTabChange(tab)}
                activeOpacity={isDualRole ? 0.7 : 1}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
              >
                <Text style={[styles.tabText, isFocused && styles.tabTextActive]}>
                  {getRoleLabel(tab)}
                </Text>
                {!isDualRole && username && (
                  <Text style={styles.username}>{username}</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Bouton ⋯ */}
        <TouchableOpacity style={styles.menuBtn} onPress={() => setSidebarOpen(true)}>
          <Text style={styles.menuBtnText}>⋯</Text>
        </TouchableOpacity>
      </View>
      <Frise height={12} />

      {/* Sidebar */}
      <Modal
        visible={sidebarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSidebarOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSidebarOpen(false)}>
          <Pressable style={styles.sidebar} onPress={() => {}}>
            <Text style={styles.sidebarTitle}>
              {username ? `👤 ${username}` : 'Menu'}
            </Text>
            {isAdmin && <Text style={styles.sidebarRole}>Gérant</Text>}

            <View style={styles.divider} />

            {/* Gestion : réservée au gérant */}
            {isAdmin && (
              <>
                <TouchableOpacity style={styles.sidebarItem} onPress={() => handleAction(onAddProduct)}>
                  <Text style={styles.sidebarIcon}>➕</Text>
                  <Text style={styles.sidebarLabel}>Ajouter un produit</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.sidebarItem} onPress={() => handleAction(onEditProduct)}>
                  <Text style={styles.sidebarIcon}>✏️</Text>
                  <Text style={styles.sidebarLabel}>Modifier un produit</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.sidebarItem} onPress={() => handleAction(onManageTables)}>
                  <Text style={styles.sidebarIcon}>🪑</Text>
                  <Text style={styles.sidebarLabel}>Gérer les tables</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.sidebarItem} onPress={() => handleAction(onManageUsers)}>
                  <Text style={styles.sidebarIcon}>👥</Text>
                  <Text style={styles.sidebarLabel}>Gérer les comptes</Text>
                </TouchableOpacity>

                <View style={styles.divider} />
              </>
            )}

            <TouchableOpacity style={styles.sidebarItem} onPress={() => handleAction(onNotifications)}>
              <Text style={styles.sidebarIcon}>🔔</Text>
              <Text style={styles.sidebarLabel}>Notifications</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity
              style={[styles.sidebarItem, styles.sidebarItemDanger]}
              onPress={() => handleAction(onLogout)}
            >
              <Text style={styles.sidebarIcon}>🚪</Text>
              <Text style={[styles.sidebarLabel, styles.sidebarLabelDanger]}>Se déconnecter</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.ink,
    paddingTop: 10,
    paddingBottom: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderTopWidth: 0,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  tabSingle: {
    backgroundColor: 'transparent',
  },
  tabText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 14,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.ivory,
  },
  tabDisabled: {
    opacity: 0.4,
  },
  tabTextDisabled: {
    color: 'rgba(255,255,255,0.3)',
  },
  username: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 4,
  },
  menuBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  menuBtnText: {
    color: 'white',
    fontSize: 22,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
  },
  sidebar: {
    backgroundColor: 'white',
    width: 260,
    marginTop: 0,
    minHeight: '100%',
    paddingTop: 50,
    paddingHorizontal: 0,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: -3, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  sidebarTitle: { fontFamily: fonts.title,
    fontSize: 20,
    color: colors.ink,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  sidebarRole: {
    fontFamily: fonts.label,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: colors.primary,
    paddingHorizontal: 20,
    marginTop: -10,
    paddingBottom: 14,
  },
  divider: {
    height: 1,
    backgroundColor: colors.sandDark,
    marginVertical: 8,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 14,
  },
  sidebarItemDanger: {
    marginTop: 4,
  },
  sidebarIcon: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  sidebarLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.ink,
  },
  sidebarLabelDanger: {
    color: colors.danger,
  },
});

export default CustomTabBar;
