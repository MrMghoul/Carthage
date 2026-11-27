// Types pour les écrans de navigation
export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Main: undefined;
  Menu: { tableId: number; tableNumber: string };
  Order: { tableId: number; tableNumber: string };
};

export type MainTabParamList = {
  Serveur: undefined;
  Cuisine: undefined;
};

// Types pour les données de l'application
export interface MenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: 'entrées' | 'plats' | 'desserts' | 'boissons';
  image?: string;
}

export interface OrderItem extends MenuItem {
  quantity: number;
  specialInstructions?: string;
}

export interface Table {
  id: number;
  number: string;
  status: 'libre' | 'occupée' | 'en_attente';
  orderTotal: number;
  orderItems?: OrderItem[];
}

export interface KitchenOrderItem {
  id: number;
  dishName: string;
  quantity: number;
  specialInstructions?: string;
  status: 'en_attente' | 'en_cours' | 'terminé';
}

export interface KitchenOrder {
  id: number;
  tableNumber: string;
  orderTime: string;
  items: KitchenOrderItem[];
  priority: 'normale' | 'urgente';
}

export interface User {
  id: number;
  name: string;
  role: 'serveur' | 'cuisinier' | 'manager';
}

// Types pour le stockage local
export interface AppState {
  tables: Table[];
  menuItems: MenuItem[];
  orders: KitchenOrder[];
  currentUser?: User;
}