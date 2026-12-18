import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import des écrans
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import WaiterScreen from '../screens/WaiterScreen';
import KitchenScreen from '../screens/KitchenScreen';
import MenuScreen from '../screens/MenuScreen';
import OrderScreen from '../screens/OrderScreen';
import AddProductScreen from '../screens/AddProductScreen';
import EditProductScreen from '../screens/EditProductScreen';
import ManageTablesScreen from '../screens/ManageTablesScreen';
import ManageUsersScreen from '../screens/ManageUsersScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import { unsubscribeThisPhone } from '../push';
import { UserProvider, useUser } from '../context/UserContext';
import CustomTabBar from './CustomTabBar';
import { apiFetch, setUnauthorizedHandler } from '../api';
import { colors } from '../theme';

const Stack = createStackNavigator();

// Layout principal : barre en haut + écran actif en dessous
const MainLayout: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, setUser } = useUser();
  const roles = user?.roles ?? [];
  const [activeTab, setActiveTab] = useState<string>(
    roles.includes('serveur') ? 'Serveur' : 'Cuisine'
  );

  const handleLogout = async () => {
    // Ce téléphone ne doit plus recevoir les notifications de ce compte
    await unsubscribeThisPhone();
    await AsyncStorage.removeItem('token');
    await AsyncStorage.removeItem('user');
    setUser(null);
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  // Si le serveur refuse le jeton (session expirée), retour à l'écran de connexion
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigation, setUser]);

  // À chaque ouverture : renouvelle le jeton pour rester connecté.
  // Fait en arrière-plan pour ne pas attendre le réveil du serveur.
  // Un jeton refusé (401) renvoie à la connexion via le gestionnaire ci-dessus.
  useEffect(() => {
    apiFetch('/api/auth/me')
      .then(async res => {
        if (!res.ok) return;
        const data = await res.json();
        await AsyncStorage.multiSet([
          ['token', data.token],
          ['user', JSON.stringify(data.user)],
        ]);
        setUser(data.user);
      })
      .catch(() => {
        // Pas de réseau : on garde la session enregistrée
      });
  }, [setUser]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ink }} edges={['top', 'bottom']}>
      <CustomTabBar
        roles={roles}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        username={user?.username}
        onLogout={handleLogout}
        onAddProduct={() => navigation.navigate('AddProduct')}
        onEditProduct={() => navigation.navigate('EditProduct')}
        onManageTables={() => navigation.navigate('ManageTables')}
        isAdmin={!!user?.is_admin}
        onManageUsers={() => navigation.navigate('ManageUsers')}
        onNotifications={() => navigation.navigate('Notifications')}
      />
      <View style={{ flex: 1 }}>
        {activeTab === 'Serveur'
          ? <WaiterScreen navigation={navigation} />
          : <KitchenScreen navigation={navigation} />
        }
      </View>
    </SafeAreaView>
  );
};

const RootNavigator: React.FC = () => {
  const { user, ready } = useUser();

  // Le temps de relire la session enregistrée sur l'appareil
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.sand, justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
      <NavigationContainer documentTitle={{ formatter: () => 'Carthage' }}>
        <Stack.Navigator
          // Déjà connecté : on ouvre directement l'app
          initialRouteName={user ? 'Main' : 'Login'}
          screenOptions={{
            headerShown: false,
            // flex: 1 : sur le web, chaque écran prend la hauteur de l'écran du téléphone
            // et ses listes défilent à l'intérieur (sinon c'est la page qui devrait défiler,
            // ce que le navigateur bloque : on ne pouvait plus descendre dans les tables)
            cardStyle: { flex: 1, backgroundColor: colors.sand },
          }}
        >
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          <Stack.Screen
            name="Main"
            component={MainLayout}
            options={{ gestureEnabled: false }}
          />
          <Stack.Screen
            name="Menu"
            component={MenuScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="Order"
            component={OrderScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="AddProduct"
            component={AddProductScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="EditProduct"
            component={EditProductScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="ManageTables"
            component={ManageTablesScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="ManageUsers"
            component={ManageUsersScreen}
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{ presentation: 'modal' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
  );
};

const AppNavigator: React.FC = () => (
  <UserProvider>
    <RootNavigator />
  </UserProvider>
);

export default AppNavigator;