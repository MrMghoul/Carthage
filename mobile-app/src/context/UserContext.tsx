import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface User {
  id: number;
  username: string;
  roles: string[];
  is_admin?: boolean; // gérant
}

interface UserContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  // false tant que la session enregistrée sur l'appareil n'a pas été relue
  ready: boolean;
}

const UserContext = createContext<UserContextType>({
  user: null,
  setUser: () => {},
  ready: false,
});

export const UserProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  // Recharge la session enregistrée au démarrage (connexion automatique)
  useEffect(() => {
    AsyncStorage.multiGet(['token', 'user'])
      .then(([[, token], [, data]]) => {
        if (token && data) setUser(JSON.parse(data));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  return (
    <UserContext.Provider value={{ user, setUser, ready }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);
