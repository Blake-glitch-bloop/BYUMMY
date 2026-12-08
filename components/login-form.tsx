'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { CakeSlice } from 'lucide-react';
import { authErrorMessage, safeNextPath, signIn } from '@/lib/auth';
import { useAuth } from './auth-provider';
import { AuthNav } from './auth-nav';

export function LoginForm() {
  const router = useRouter();
  const { user, loading, signedIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  function destination() { return safeNextPath(new URLSearchParams(window.location.search).get('next')); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true; setPending(true); setError('');
    try {
      const current = await signIn(email, password);
      signedIn(current); setPassword(''); router.replace(destination());
    } catch (error) { setError(authErrorMessage(error)); }
    finally { submitting.current = false; setPending(false); }
  }
  return <div className="signup-shell"><header className="navbar"><div className="nav-inner"><Link href="/" className="brand"><span className="brand-icon"><CakeSlice size={25}/></span><span><span className="brand-title">reddit <b>byummy</b></span><span className="brand-subtitle">version CAKEPARTY</span></span></Link><AuthNav/></div></header><main className="signup-main"><Link href="/" className="back-link">Back to the feed</Link><section className="post-card signup-card"><span className="signup-eyebrow">YOUR SLICE IS WAITING</span><h1 className="form-title">Welcome back.</h1>
    {loading ? <p className="form-caption" role="status">Checking your session…</p> : user ? <><p className="form-caption">You’re signed in as {user.name.trim() || user.email}.</p><button className="primary-button" onClick={() => router.replace(destination())}>Continue</button></> : <><p className="form-caption">Sign in to post and join the conversation.</p><form className="content-form" onSubmit={submit} aria-busy={pending}><label htmlFor="login-email">Email</label><input id="login-email" type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={email} onChange={e => setEmail(e.target.value)} disabled={pending}/><label htmlFor="login-password">Password</label><input id="login-password" type="password" name="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={pending}/><p className="signup-help">You’ll stay signed in on this browser until you sign out or your session expires.</p>{error && <p className="data-error" role="alert">{error}</p>}<button className="primary-button signup-submit" disabled={pending || !email.trim() || !password}>{pending ? 'Signing in…' : 'Sign In'}</button></form><p className="auth-footer">New here? <Link href="/signup/" onClick={e => { e.preventDefault(); router.push(`/signup/?next=${encodeURIComponent(destination())}`); }}>Create an account</Link></p></>}
  </section></main></div>;
}
