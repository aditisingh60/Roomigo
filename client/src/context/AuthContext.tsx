import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAccessToken } from '../lib/api';

type User = { id: string; name: string; email: string; onboardingCompleted: boolean; profile: Record<string, any> };
type AuthValue = {
  currentUser: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signup: (input: { fullName: string; email: string; password: string; confirmPassword: string }) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (profileData: Record<string, unknown>) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = (result: { accessToken: string; user: User }) => {
    setAccessToken(result.accessToken);
    setCurrentUser(result.user);
  };

  useEffect(() => {
    // Remove the prototype's client-side account/session store. Session now lives in an httpOnly cookie.
    localStorage.removeItem('roomigo_registered_users');
    localStorage.removeItem('roomigo_current_user');
    let active = true;
    api.post<{ accessToken: string }>('/auth/refresh')
      .then(({ accessToken }) => {
        setAccessToken(accessToken);
        return api.get<{ user: User }>('/auth/me');
      })
      .then(({ user }) => { if (active) setCurrentUser(user); })
      .catch(() => { if (active) { setAccessToken(null); setCurrentUser(null); } })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const login: AuthValue['login'] = async (email, password) => {
    try {
      const result = await api.post<{ accessToken: string; user: User }>('/auth/login', { email, password });
      applySession(result);
      return { success: true };
    } catch (error) { return { success: false, error: (error as Error).message }; }
  };

  const signup: AuthValue['signup'] = async (input) => {
    if (input.password !== input.confirmPassword) return { success: false, error: 'Passwords do not match.' };
    try {
      const result = await api.post<{ accessToken: string; user: User }>('/auth/signup', {
        name: input.fullName, email: input.email, password: input.password,
      });
      applySession(result);
      return { success: true };
    } catch (error) { return { success: false, error: (error as Error).message }; }
  };

  const updateProfile: AuthValue['updateProfile'] = async (profileData) => {
    const result = await api.patch<{ user: User }>('/me/profile', profileData);
    setCurrentUser(result.user);
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } finally { setAccessToken(null); setCurrentUser(null); }
  };

  const value = useMemo(() => ({ currentUser, isAuthenticated: !!currentUser, isLoading, login, signup, updateProfile, logout }), [currentUser, isLoading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
