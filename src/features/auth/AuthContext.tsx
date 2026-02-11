import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getCurrentUser, loginByEmail, logoutCurrentUser, registerByEmail } from './authApi';
import type { AuthUser } from './types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string;
  loading: boolean;
  authError: string;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AUTH_TOKEN_KEY = 'readlang_auth_token';

const AuthContext = createContext<AuthContextValue | null>(null);

function readTokenFromStorage(): string {
  return localStorage.getItem(AUTH_TOKEN_KEY)?.trim() || '';
}

function writeTokenToStorage(token: string): void {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    return;
  }
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string>(() => readTokenFromStorage());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string>('');

  const loadCurrentUser = useCallback(async (activeToken: string) => {
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const result = await getCurrentUser(activeToken);
      setUser(result.user);
      setAuthError('');
    } catch {
      setUser(null);
      setToken('');
      writeTokenToStorage('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCurrentUser(token);
  }, [loadCurrentUser, token]);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const result = await loginByEmail(email, password);
      setToken(result.token);
      setUser(result.user);
      writeTokenToStorage(result.token);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      setAuthError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (email: string, password: string, name?: string) => {
    setLoading(true);
    setAuthError('');
    try {
      const result = await registerByEmail(email, password, name);
      setToken(result.token);
      setUser(result.user);
      writeTokenToStorage(result.token);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Register failed';
      setAuthError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    const currentToken = token;
    setToken('');
    setUser(null);
    setAuthError('');
    writeTokenToStorage('');
    if (!currentToken) return;
    try {
      await logoutCurrentUser(currentToken);
    } catch {
      // Ignore network/logout failures after local session clear.
    }
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      loading,
      authError,
      login,
      register,
      logout,
    }),
    [authError, loading, login, logout, register, token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return value;
}
