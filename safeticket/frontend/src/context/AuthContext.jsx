import React, { createContext, useContext, useState, useEffect } from 'react';
import axiosClient from '../api/axiosClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('safeticket_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('safeticket_token');
    if (!token) {
      setLoading(false);
      return;
    }
    axiosClient
      .get('/auth/profile')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('safeticket_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        localStorage.removeItem('safeticket_token');
        localStorage.removeItem('safeticket_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await axiosClient.post('/auth/login', { email, password });
    localStorage.setItem('safeticket_token', res.data.token);
    localStorage.setItem('safeticket_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await axiosClient.post('/auth/register', payload);
    localStorage.setItem('safeticket_token', res.data.token);
    localStorage.setItem('safeticket_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await axiosClient.post('/auth/logout');
    } catch (_) {
      // Ignore network errors on logout
    }
    localStorage.removeItem('safeticket_token');
    localStorage.removeItem('safeticket_user');
    setUser(null);
  };

  const refreshProfile = async () => {
    const res = await axiosClient.get('/auth/profile');
    setUser(res.data.user);
    localStorage.setItem('safeticket_user', JSON.stringify(res.data.user));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
