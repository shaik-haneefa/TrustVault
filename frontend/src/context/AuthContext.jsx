import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchCsrfToken,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService';
import { clearCsrfToken, setSessionExpiredHandler } from '../services/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState('');

  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      await fetchCsrfToken();
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      clearCsrfToken();
      setSessionMessage('Your session expired. Please sign in again.');
    });

    return () => setSessionExpiredHandler(null);
  }, []);

  const register = useCallback(async (payload) => {
    return registerUser(payload);
  }, []);

  const login = useCallback(async (credentials) => {
    const loggedInUser = await loginUser(credentials);
    setUser(loggedInUser);
    setSessionMessage('');
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  }, []);

  const clearSessionMessage = useCallback(() => setSessionMessage(''), []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    sessionMessage,
    clearSessionMessage,
    register,
    login,
    logout,
    restoreSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
