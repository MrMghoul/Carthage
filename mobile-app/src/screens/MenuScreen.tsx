import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  ActivityIndicator,
  ScrollView,
  TextInput,
} from 'react-native';
import { showAlert } from '../alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface MenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  available?: boolean;
  parent_id?: number | null; // sous-produit (ex. Coca) d'un produit (ex. Soda)
}

interface CartItem extends MenuItem {
  quantity: number;
  note?: string; // pour la cuisine, ex. « sans piment »
}

interface MenuScreenProps {
  navigation: any;
  route: any;
}

const MenuScreen: React.FC<MenuScreenProps> = ({ navigation, route }) => {
  const { tableId, tableNumber } = route.params;
  
  const [selectedCategory, setSelectedCategory] = useState<string>('plats');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showRecap, setShowRecap] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);

  useEffect(() => {
    apiFetch(`/api/menu`)
      .then(res => res.json())
      .then(data => setMenuItems(
        Array.isArray(data)
          ? data.map((item: any) => ({ ...item, price: parseFloat(item.price) }))
          : []
      ))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = ['autres', 'plats', 'desserts', 'boissons'];

  // Produit dont on choisit le sous-produit (ex. Soda → Coca / Oasis)
  const [chooser, setChooser] = useState<MenuItem | null>(null);

  const choicesOf = (productId: number) => menuItems.filter(item => item.parent_id === productId);
  const filteredItems = menuItems.filter(item => item.category === selectedCategory && !item.parent_id);

  // Toucher un produit : l'ajoute, ou ouvre la liste de ses choix s'il en a
  const handleProductPress = (item: MenuItem) => {
    if (choicesOf(item.id).length > 0) setChooser(item);
    else addToCart(item);
  };

  // Un choix est ajouté sous le nom « Produit (choix) », comme sur la commande
  const addChoice = (parent: MenuItem, choice: MenuItem) =>
    addToCart({ ...choice, name: `${parent.name} (${choice.name})` });

  // Ligne du récap dont la note est ouverte
  const [noteOpen, setNoteOpen] = useState<number | null>(null);
  const setNote = (itemId: number, note: string) =>
    setCart(prev => prev.map(c => (c.id === itemId ? { ...c, note } : c)));

  const cartQuantity = (itemId: number) => cart.find(c => c.id === itemId)?.quantity ?? 0;

  const addToCart = (item: MenuItem) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(cartItem => cartItem.id === item.id);
      if (existingItem) {
        return prevCart.map(cartItem =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem
        );
      } else {
        return [...prevCart, { ...item, quantity: 1 }];
      }
    });
  };

  const removeFromCart = (itemId: number) => {
    setCart(prevCart => {
      return prevCart.map(item =>
        item.id === itemId
          ? { ...item, quantity: Math.max(0, item.quantity - 1) }
          : item
      ).filter(item => item.quantity > 0);
    });
  };

  const getTotalPrice = () => {
    return cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const getTotalItems = () => cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleValidate = async () => {
    if (cart.length === 0) return;
    setValidating(true);
    try {
      const response = await apiFetch(`/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableId,
          items: cart.map(item => ({
            id: item.id,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            ...(item.note?.trim() ? { note: item.note.trim() } : {}),
          })),
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        showAlert('Commande non envoyée', data.error || 'Impossible de sauvegarder la commande.');
        return;
      }
      // Pas de fenêtre de confirmation : on revient directement aux tables,
      // où la table apparaît occupée avec son nouveau total
      setShowRecap(false);
      navigation.goBack();
    } catch {
      showAlert('Erreur', 'Impossible de sauvegarder la commande.');
    } finally {
      setValidating(false);
    }
  };

  const renderMenuItem = ({ item }: { item: MenuItem }) => {
    const choices = choicesOf(item.id);
    const prices = choices.map(c => c.price);
    const priceLabel =
      choices.length > 0 && Math.min(...prices) !== Math.max(...prices)
        ? `${Math.min(...prices).toFixed(2)} – ${Math.max(...prices).toFixed(2)} €`
        : `${(choices[0]?.price ?? item.price).toFixed(2)} €`;
    return (
      <TouchableOpacity style={styles.menuItem} onPress={() => handleProductPress(item)}>
        <View style={styles.menuItemContent}>
          <Text style={styles.itemName}>{item.name}</Text>
          {choices.length > 0 ? (
            <Text style={styles.itemChoices} numberOfLines={1}>
              {choices.map(c => c.name).join(' · ')}
            </Text>
          ) : (
            !!item.description && <Text style={styles.itemDescription}>{item.description}</Text>
          )}
          <Text style={styles.itemPrice}>{priceLabel}</Text>
        </View>
        <View style={styles.addButton}>
          <Text style={styles.addButtonText}>{choices.length > 0 ? '›' : '+'}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Table {tableNumber}</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Catégories */}
      <View style={styles.categories}>
        {categories.map(category => (
          <TouchableOpacity
            key={category}
            style={[styles.categoryButton, selectedCategory === category && styles.selectedCategory]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text style={[styles.categoryText, selectedCategory === category && styles.selectedCategoryText]}>
              {category.charAt(0).toUpperCase() + category.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Liste produits */}
      <FlatList
        data={filteredItems}
        renderItem={renderMenuItem}
        keyExtractor={(item) => item.id.toString()}
        style={styles.menuList}
        contentContainerStyle={{ padding: 12, paddingBottom: cart.length > 0 ? 90 : 12 }}
        ListEmptyComponent={
          loading
            ? <Text style={styles.emptyCart}>Chargement...</Text>
            : <Text style={styles.emptyCart}>Aucun produit dans cette catégorie</Text>
        }
      />

      {/* Barre sticky total */}
      {cart.length > 0 && (
        <View style={styles.stickyBar}>
          {/* Gauche : ouvre le récap pour ajuster les quantités */}
          <TouchableOpacity
            style={styles.stickyLeft}
            onPress={() => setShowRecap(true)}
            activeOpacity={0.7}
            accessibilityLabel="Voir le récapitulatif"
          >
            <Text style={styles.stickyCount}>
              {getTotalItems()} article{getTotalItems() > 1 ? 's' : ''} · ▲ Récap
            </Text>
            <Text style={styles.stickyTotal}>{getTotalPrice().toFixed(2)} €</Text>
          </TouchableOpacity>
          {/* Droite : envoie la commande directement */}
          <TouchableOpacity
            style={[styles.stickyValidate, validating && { opacity: 0.7 }]}
            onPress={handleValidate}
            disabled={validating}
            accessibilityLabel="Valider la commande"
          >
            {validating ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.stickyValidateText}>✅ Valider</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Choix d'un sous-produit (ex. Soda → Coca, Oasis) */}
      <Modal visible={chooser !== null} transparent animationType="fade" onRequestClose={() => setChooser(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{chooser?.name}</Text>
              <TouchableOpacity onPress={() => setChooser(null)} accessibilityLabel="Fermer">
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.recapList}>
              {chooser && choicesOf(chooser.id).map(choice => {
                const qty = cartQuantity(choice.id);
                return (
                  <TouchableOpacity
                    key={choice.id}
                    style={[styles.choiceRow, qty > 0 && styles.choiceRowSelected]}
                    onPress={() => addChoice(chooser, choice)}
                    accessibilityLabel={`Ajouter ${chooser.name} ${choice.name}`}
                  >
                    <Text style={styles.choiceName}>{choice.name}</Text>
                    <Text style={styles.choicePrice}>{choice.price.toFixed(2)} €</Text>
                    {qty > 0 ? (
                      <View style={styles.choiceCount}>
                        <Text style={styles.choiceCountText}>{qty}</Text>
                      </View>
                    ) : (
                      <View style={styles.addButton}>
                        <Text style={styles.addButtonText}>+</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.validateBtn} onPress={() => setChooser(null)}>
                <Text style={styles.validateBtnText}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal récap */}
      <Modal visible={showRecap} transparent animationType="slide" onRequestClose={() => setShowRecap(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Récap — Table {tableNumber}</Text>
              <TouchableOpacity onPress={() => setShowRecap(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.recapList} showsVerticalScrollIndicator={false}>
              {cart.map(item => (
                <View key={item.id} style={styles.recapItem}>
                <View style={styles.recapRow}>
                  <View style={styles.recapInfo}>
                    <Text style={styles.recapName}>{item.name}</Text>
                    <Text style={styles.recapPrice}>{item.price.toFixed(2)} € / unité</Text>
                    <TouchableOpacity
                      onPress={() => setNoteOpen(noteOpen === item.id ? null : item.id)}
                      accessibilityLabel={`Note pour ${item.name}`}
                    >
                      <Text style={[styles.noteLink, !!item.note?.trim() && styles.noteLinkFilled]} numberOfLines={1}>
                        📝 {item.note?.trim() ? item.note.trim() : 'Ajouter une note'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.recapQty}>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => removeFromCart(item.id)}>
                      <Text style={styles.qtyBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyValue}>{item.quantity}</Text>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => addToCart(item)}>
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.recapSubtotal}>{(item.price * item.quantity).toFixed(2)} €</Text>
                </View>
                {noteOpen === item.id && (
                  <TextInput
                    style={styles.noteInput}
                    value={item.note ?? ''}
                    onChangeText={text => setNote(item.id, text)}
                    placeholder="ex : un sans piment, bien cuit…"
                    placeholderTextColor={colors.placeholder}
                    maxLength={200}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={() => setNoteOpen(null)}
                    accessibilityLabel={`Note pour ${item.name}`}
                  />
                )}
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalFooter}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{getTotalPrice().toFixed(2)} €</Text>
              </View>
              <TouchableOpacity
                style={[styles.validateBtn, validating && { opacity: 0.7 }]}
                onPress={handleValidate}
                disabled={validating}
              >
                {validating
                  ? <ActivityIndicator color="white" />
                  : <Text style={styles.validateBtnText}>✅ Valider la commande</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.primary,
  },
  backButton: { color: 'white', fontSize: 16 },
  title: { fontFamily: fonts.title, fontSize: 22, color: 'white' },
  categories: {
    flexDirection: 'row',
    backgroundColor: 'white',
    paddingVertical: 10,
  },
  categoryButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 15,
    alignItems: 'center',
  },
  selectedCategory: { backgroundColor: colors.primary },
  categoryText: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  selectedCategoryText: { color: 'white' },
  menuList: { flex: 1 },
  menuItem: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  menuItemContent: { flex: 1, marginRight: 10 },
  itemName: { fontSize: 17, fontWeight: 'bold', color: colors.ink, marginBottom: 4 },
  itemDescription: { fontSize: 13, color: colors.muted, marginBottom: 6 },
  itemChoices: { fontSize: 13, color: colors.primary, marginBottom: 6 },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.sandDark,
    backgroundColor: 'white',
  },
  choiceRowSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  choiceName: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
  choicePrice: { fontSize: 15, fontWeight: '600', color: colors.muted },
  choiceCount: {
    backgroundColor: colors.primary,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceCountText: { color: 'white', fontSize: 17, fontWeight: 'bold' },
  itemPrice: { fontSize: 16, fontWeight: 'bold', color: colors.ink },
  addButton: {
    backgroundColor: colors.success,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: { color: 'white', fontSize: 22, fontWeight: 'bold' },
  emptyCart: { fontSize: 16, color: colors.muted, textAlign: 'center', marginTop: 50 },
  // Barre sticky
  stickyBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  stickyLeft: { flex: 1, paddingVertical: 2 },
  stickyCount: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  stickyTotal: { color: 'white', fontSize: 20, fontWeight: 'bold', marginTop: 2 },
  stickyValidate: {
    backgroundColor: colors.success,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 22,
    minWidth: 130,
    alignItems: 'center',
  },
  stickyValidateText: { color: 'white', fontSize: 17, fontWeight: 'bold' },
  // Modal recap
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: 'white',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    paddingBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.sandDark,
  },
  modalTitle: { fontFamily: fonts.title, fontSize: 22, color: colors.ink },
  modalClose: { fontSize: 20, color: colors.muted, padding: 4 },
  recapList: { paddingHorizontal: 16, paddingTop: 8 },
  recapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  recapInfo: { flex: 1 },
  recapName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  recapPrice: { fontSize: 12, color: colors.muted, marginTop: 2 },
  recapQty: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, gap: 8 },
  qtyBtn: {
    backgroundColor: colors.primary,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyBtnText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  qtyValue: { fontSize: 16, fontWeight: 'bold', color: colors.ink, minWidth: 24, textAlign: 'center' },
  recapItem: {
    borderBottomWidth: 1,
    borderBottomColor: colors.sandDeep,
  },
  noteLink: { fontSize: 13, color: colors.primary, marginTop: 4 },
  noteLinkFilled: { fontWeight: '700' },
  noteInput: {
    backgroundColor: colors.sand,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sandDark,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
    marginBottom: 12,
  },
  recapSubtotal: { fontSize: 15, fontWeight: 'bold', color: colors.ink, minWidth: 64, textAlign: 'right' },
  modalFooter: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  totalLabel: { fontSize: 18, fontWeight: 'bold', color: colors.ink },
  totalValue: { fontSize: 22, fontWeight: 'bold', color: colors.ink },
  validateBtn: {
    backgroundColor: colors.success,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    elevation: 4,
  },
  validateBtnText: { color: 'white', fontSize: 17, fontWeight: 'bold' },
});

export default MenuScreen;