/**
 * Carthage — application de gestion de commandes
 */

import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  CormorantGaramond_700Bold,
  CormorantGaramond_600SemiBold_Italic,
} from '@expo-google-fonts/cormorant-garamond';
import { Amiri_700Bold } from '@expo-google-fonts/amiri';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import { registerServiceWorker } from './src/push';
import { listenForKitchenPush } from './src/kitchenAlert';

// Service worker : reçoit les notifications, même app fermée (version web)
registerServiceWorker();
// App ouverte : une notification « nouveau bon » déclenche la sonnerie de la cuisine
listenForKitchenPush();

export default function App() {
  // Polices de la charte Carthage (les mêmes que sur les boîtes et le menu)
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_700Bold,
    CormorantGaramond_600SemiBold_Italic,
    Amiri_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // En cas d'échec de chargement, on affiche quand même l'app avec les polices système
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <AppNavigator />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
