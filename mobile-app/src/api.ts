import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from './config';

let onUnauthorized: (() => void) | null = null;

// Appelé quand le serveur refuse le jeton (absent ou expiré) :
// permet à l'app de renvoyer l'utilisateur sur l'écran de connexion.
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

// Comme fetch, mais préfixe l'URL du backend et ajoute le jeton de connexion.
// Exemple : apiFetch('/api/menu')
export const apiFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  const token = await AsyncStorage.getItem('token');
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (response.status === 401) {
    await AsyncStorage.multiRemove(['token', 'user']);
    onUnauthorized?.();
  }

  return response;
};
