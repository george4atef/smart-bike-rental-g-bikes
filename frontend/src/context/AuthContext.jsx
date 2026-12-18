import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { jwtDecode } from 'jwt-decode';
import client, { TOKEN_KEY, USER_KEY } from '../api/client.js';

const AuthContext = createContext(null);

// Read the saved session; an expired or unreadable token counts as logged out.
function loadUser() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const { sub, role, exp } = jwtDecode(token);
    if (exp && exp * 1000 < Date.now()) throw new Error('expired');
    const saved = JSON.parse(localStorage.getItem(USER_KEY) || '{}');
    return { id: sub, role, name: saved.full_name || '' };
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadUser);

  const save = (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(loadUser());
    return data.user;
  };

  const login = async (email, password) =>
    save((await client.post('/auth/login', { email, password })).data);

  const register = async (form) =>
    save((await client.post('/auth/register', form)).data);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // Log out automatically when the token runs out while the app is open.
  useEffect(() => {
    const t = setInterval(() => {
      if (user && !loadUser()) logout();
    }, 30000);
    return () => clearInterval(t);
  }, [user, logout]);

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
