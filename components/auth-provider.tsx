'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Models } from 'appwrite';
import { authErrorMessage, getCurrentUser, signOut } from '@/lib/auth';

type User = Models.User<Models.Preferences>;
type AuthState = {
  user: User | null; loading: boolean; error: string;
  refresh: () => Promise<void>; signedIn: (user: User) => void; logout: () => Promise<void>;
};
const AuthContext = createContext<AuthState | null>(null);

function announceChange() {
  // Cross-tab notification only. Passwords and session secrets are managed by Appwrite.
  try { localStorage.setItem('cakeparty-auth-change', `${Date.now()}-${Math.random()}`); } catch { /* Focus refresh still works. */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    try {
      const current = await getCurrentUser();
      if (version === request.current) { setUser(current); setError(''); }
    } catch {
      if (version === request.current) { setUser(null); setError(''); }
    } finally { if (version === request.current) setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const focus = () => { void refresh(); };
    const visibility = () => { if (document.visibilityState === 'visible') void refresh(); };
    const storage = (event: StorageEvent) => { if (event.key === 'cakeparty-auth-change') void refresh(); };
    const expired = () => { request.current++; setUser(null); setLoading(false); setError(''); };
    window.addEventListener('focus', focus);
    window.addEventListener('pageshow', focus);
    window.addEventListener('storage', storage);
    window.addEventListener('cakeparty-session-expired', expired);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      request.current++;
      window.removeEventListener('focus', focus);
      window.removeEventListener('pageshow', focus);
      window.removeEventListener('storage', storage);
      window.removeEventListener('cakeparty-session-expired', expired);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [refresh]);
  const signedIn = useCallback((current: User) => {
    request.current++; setUser(current); setLoading(false); setError(''); announceChange();
  }, []);
  const logout = useCallback(async () => {
    try {
      await signOut();
      request.current++; setUser(null); setLoading(false); setError(''); announceChange();
    } catch (error) { throw new Error(authErrorMessage(error)); }
  }, []);
  return <AuthContext.Provider value={{ user, loading, error, refresh, signedIn, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('AuthProvider is required.');
  return auth;
}
