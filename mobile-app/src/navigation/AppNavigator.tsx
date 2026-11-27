import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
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
import { UserProvider, useUser } from '../context/UserContext';
import CustomTabBar from './CustomTabBar';
import { setUnauthorizedHandler } from '../api';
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

const AppNavigator: React.FC = () => {
  return (
    <UserProvider>
      <NavigationContainer documentTitle={{ formatter: () => 'Carthage' }}>
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: colors.sand },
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
        </Stack.Navigator>
      </NavigationContainer>
    </UserProvider>
  );
};

export default AppNavigator;