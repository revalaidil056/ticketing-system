import { createContext, useContext, useMemo, useState } from 'react';
import api from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ticketing_user')) || null;
    } catch {
      return null;
    }
  });

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    localStorage.setItem('ticketing_token', data.data.token);
    localStorage.setItem('ticketing_user', JSON.stringify(data.data.user));
    setUser(data.data.user);
    return data.data.user;
  };

  const register = async (details) => {
    const { data } = await api.post('/auth/register', details);
    localStorage.setItem('ticketing_token', data.data.token);
    localStorage.setItem('ticketing_user', JSON.stringify(data.data.user));
    setUser(data.data.user);
    return data.data.user;
  };

  const logout = () => {
    localStorage.removeItem('ticketing_token');
    localStorage.removeItem('ticketing_user');
    setUser(null);
  };

  const value = useMemo(() => ({ user, login, register, logout }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
