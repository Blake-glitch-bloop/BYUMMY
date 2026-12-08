'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from './auth-provider';

export function AuthNav() {
  const { user, loading, error, refresh, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  async function leave() {
    if (pending) return;
    setPending(true); setLogoutError('');
    try { await logout(); } catch (error) { setLogoutError((error as Error).message); }
    finally { setPending(false); }
  }
  return <div className="auth-nav">
    {loading ? <span className="auth-status" role="status">Checking sign-in…</span> : user ? <><span className="auth-user" title={user.name.trim() || user.email}>{user.name.trim() || user.email}</span><button className="navbar-signup" onClick={leave} disabled={pending}>{pending ? 'Signing out…' : 'Sign Out'}</button></> : <><Link href="/login/" className="navbar-signup">Sign In</Link><Link href="/signup/" className="auth-signup-link">Sign up</Link></>}
    {error && <button className="auth-retry" onClick={() => void refresh()}>Retry sign-in check</button>}
    {logoutError && <p className="auth-nav-error" role="alert">{logoutError}</p>}
  </div>;
}
