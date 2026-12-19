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
import { apiFetch } from '../api';
import { colors, fonts, radius, type } from '../theme';
import Icon from '../components/Icon';
import { Button, Card, IconButton, Screen, ScreenHeader } from '../components/ui';

const euros = (value: number) => `${value.toFixed(2).replace('.', ',')} €`;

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
        ? `${euros(Math.min(...prices))} – ${euros(Math.max(...prices))}`
        : euros(choices[0]?.price ?? item.price);
    const inCart = choices.length > 0
      ? choices.reduce((sum, c) => sum + cartQuantity(c.id), 0)
      : cartQuantity(item.id);
    return (
      <TouchableOpacity
        onPress={() => handleProductPress(item)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={choices.length > 0 ? `${item.name}, choisir` : `Ajouter ${item.name}`}
      >
        <Card style={[styles.menuItem, inCart > 0 && styles.menuItemInCart]}>
          <View style={styles.menuItemContent}>
            <Text style={styles.itemName}>{item.name}</Text>
            {choices.length > 0 ? (
              <Text style={styles.itemChoices} numberOfLines={1}>{choices.map(c => c.name).join(' · ')}</Text>
            ) : (
              !!item.description && <Text style={styles.itemDescription} numberOfLines={2}>{item.description}</Text>
            )}
            <Text style={styles.itemPrice}>{priceLabel}</Text>
          </View>
          {inCart > 0 ? (
            <View style={styles.countBubble}><Text style={styles.countText}>{inCart}</Text></View>
          ) : (
            <View style={styles.addBubble}>
              <Icon name={choices.length > 0 ? 'chevron' : 'plus'} size={20} color="#FFFFFF" strokeWidth={2.4} />
            </View>
          )}
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <Screen>
      <ScreenHeader title={`Table ${tableNumber}`} subtitle="Prise de commande" onBack={() => navigation.goBack()} />

      <View style={styles.body}>
        {/* Catégories */}
        <View style={styles.categories} accessibilityRole="tablist">
          {categories.map(category => {
            const active = selectedCategory === category;
            return (
              <TouchableOpacity
                key={category}
                style={[styles.categoryButton, active && styles.categoryButtonActive]}
                onPress={() => setSelectedCategory(category)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Liste produits */}
        <FlatList
          data={filteredItems}
          renderItem={renderMenuItem}
          keyExtractor={(item) => item.id.toString()}
          style={{ flex: 1 }}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            loading
              ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
              : <Text style={styles.empty}>Aucun produit dans cette catégorie</Text>
          }
        />

        {/* Barre du bas : récap à gauche, validation directe à droite */}
        {cart.length > 0 && (
          <View style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.bottomLeft}
              onPress={() => setShowRecap(true)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Voir le récapitulatif"
            >
              <Text style={styles.bottomCount}>
                {getTotalItems()} article{getTotalItems() > 1 ? 's' : ''} · Récap
              </Text>
              <Text style={styles.bottomTotal}>{euros(getTotalPrice())}</Text>
            </TouchableOpacity>
            <Button
              label="Valider"
              variant="success"
              icon="check"
              onPress={handleValidate}
              loading={validating}
              height={52}
              style={{ minWidth: 140 }}
              accessibilityLabel="Valider la commande"
            />
          </View>
        )}
      </View>

      {/* Choix d'un sous-produit (ex. Soda → Coca, Oasis) */}
      <Modal visible={chooser !== null} transparent animationType="fade" onRequestClose={() => setChooser(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{chooser?.name}</Text>
              <IconButton icon="close" label="Fermer" size={40} onPress={() => setChooser(null)} />
            </View>
            <ScrollView style={styles.sheetList} contentContainerStyle={{ gap: 8 }}>
              {chooser && choicesOf(chooser.id).map(choice => {
                const qty = cartQuantity(choice.id);
                return (
                  <TouchableOpacity
                    key={choice.id}
                    style={[styles.choiceRow, qty > 0 && styles.choiceRowSelected]}
                    onPress={() => addChoice(chooser, choice)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ajouter ${chooser.name} ${choice.name}`}
                  >
                    <Text style={styles.choiceName}>{choice.name}</Text>
                    <Text style={styles.choicePrice}>{euros(choice.price)}</Text>
                    {qty > 0 ? (
                      <View style={styles.countBubble}><Text style={styles.countText}>{qty}</Text></View>
                    ) : (
                      <View style={styles.addBubble}><Icon name="plus" size={20} color="#FFFFFF" strokeWidth={2.4} /></View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={styles.sheetFooter}>
              <Button label="OK" onPress={() => setChooser(null)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Récapitulatif */}
      <Modal visible={showRecap} transparent animationType="slide" onRequestClose={() => setShowRecap(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Récap · Table {tableNumber}</Text>
              <IconButton icon="close" label="Fermer" size={40} onPress={() => setShowRecap(false)} />
            </View>

            <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
              {cart.map((item, index) => (
                <View key={item.id} style={[styles.recapItem, index > 0 && styles.recapItemBorder]}>
                  <View style={styles.recapRow}>
                    <View style={styles.recapInfo}>
                      <Text style={styles.recapName}>{item.name}</Text>
                      <Text style={styles.recapPrice}>{euros(item.price)} / unité</Text>
                      <TouchableOpacity
                        style={styles.noteLinkRow}
                        onPress={() => setNoteOpen(noteOpen === item.id ? null : item.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Note pour ${item.name}`}
                      >
                        <Icon name="note" size={14} color={colors.primary} />
                        <Text style={[styles.noteLink, !!item.note?.trim() && styles.noteLinkFilled]} numberOfLines={1}>
                          {item.note?.trim() ? item.note.trim() : 'Ajouter une note'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.qtyRow}>
                      <TouchableOpacity style={styles.qtyMinus} onPress={() => removeFromCart(item.id)} accessibilityRole="button" accessibilityLabel={`Retirer un ${item.name}`}>
                        <Text style={styles.qtyMinusText}>−</Text>
                      </TouchableOpacity>
                      <Text style={styles.qtyValue}>{item.quantity}</Text>
                      <TouchableOpacity style={styles.qtyPlus} onPress={() => addToCart(item)} accessibilityRole="button" accessibilityLabel={`Ajouter un ${item.name}`}>
                        <Text style={styles.qtyPlusText}>+</Text>
                      </TouchableOpacity>
                    </View>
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

            <View style={styles.sheetFooter}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue}>{euros(getTotalPrice())}</Text>
              </View>
              <Button label="Valider la commande" variant="success" icon="check" onPress={handleValidate} loading={validating} height={52} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { flex: 1, backgroundColor: colors.sand },
  categories: {
    flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6,
  },
  categoryButton: {
    flex: 1, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line,
  },
  categoryButtonActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  categoryText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  categoryTextActive: { color: '#FFFFFF' },
  list: { padding: 16, paddingTop: 8, paddingBottom: 24, gap: 10 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, fontFamily: fonts.body, fontSize: 15 },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  menuItemInCart: { borderColor: colors.primary, borderWidth: 1.5 },
  menuItemContent: { flex: 1, gap: 3 },
  itemName: { ...type.item, fontSize: 17 },
  itemDescription: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  itemChoices: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  itemPrice: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink, marginTop: 3 },
  addBubble: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  countBubble: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.ink,
    alignItems: 'center', justifyContent: 'center',
  },
  countText: { fontFamily: fonts.bold, fontSize: 17, color: '#FFFFFF' },
  bottomBar: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: colors.ink,
  },
  bottomLeft: { flex: 1 },
  bottomCount: { fontFamily: fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.75)' },
  bottomTotal: { fontFamily: fonts.bold, fontSize: 20, color: '#FFFFFF', marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(20,40,90,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.sand, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '82%', paddingBottom: 20,
  },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12,
  },
  sheetTitle: { fontFamily: fonts.title, fontSize: 24, color: colors.ink, flexShrink: 1 },
  sheetList: { paddingHorizontal: 16 },
  sheetFooter: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  choiceRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: colors.line, backgroundColor: '#FFFFFF',
  },
  choiceRowSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  choiceName: { flex: 1, ...type.item, fontSize: 17 },
  choicePrice: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  recapItem: { paddingVertical: 12 },
  recapItemBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  recapRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recapInfo: { flex: 1, gap: 2 },
  recapName: { ...type.item },
  recapPrice: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  noteLinkRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, alignSelf: 'flex-start' },
  noteLink: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  noteLinkFilled: { fontFamily: fonts.bold },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyMinus: {
    width: 40, height: 40, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.sandDark,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  qtyMinusText: { fontFamily: fonts.semibold, fontSize: 20, color: colors.ink },
  qtyPlus: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  qtyPlusText: { fontFamily: fonts.semibold, fontSize: 20, color: '#FFFFFF' },
  qtyValue: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink, minWidth: 22, textAlign: 'center' },
  noteInput: {
    marginTop: 10, height: 46, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary,
    backgroundColor: '#FFFFFF', paddingHorizontal: 12, fontFamily: fonts.body, fontSize: 15, color: colors.ink,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  totalLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  totalValue: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink },
});

export default MenuScreen;
