// PLACEHOLDER - Sara replaces this file.
import { createContext, useContext } from 'react';

const AuthContext = createContext(null);
const notReady = async () => { throw new Error('AuthContext is not implemented yet'); };

export function AuthProvider({ children }) {
  return (
    <AuthContext.Provider value={{ user: null, login: notReady, register: notReady, logout: () => {} }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
