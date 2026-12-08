'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Check, CakeSlice } from 'lucide-react';
import { safeNextPath, signUp, signupErrorMessage } from '@/lib/auth';
import { useAuth } from './auth-provider';
import { AuthNav } from './auth-nav';

export function SignupForm() {
  const router = useRouter();
  const { user: currentUser, signedIn } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [createdName, setCreatedName] = useState('');
  const [accountCreated, setAccountCreated] = useState(false);
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    if (password !== confirmation) { setError('The passwords don’t match. Please try again.'); return; }
    submitting.current = true;
    setPending(true);
    try {
      const user = await signUp(name, email, password);
      signedIn(user);
      setPassword(''); setConfirmation('');
      setCreatedName(user.name || name.trim());
    } catch (error) {
      if ((error as { accountCreated?: boolean })?.accountCreated) { setAccountCreated(true); setPassword(''); setConfirmation(''); }
      setError(signupErrorMessage(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function continueToApp() { router.replace(safeNextPath(new URLSearchParams(window.location.search).get('next'))); }
  function loginLink() { router.push(`/login/?next=${encodeURIComponent(safeNextPath(new URLSearchParams(window.location.search).get('next')))}`); }
  return <div className="signup-shell"><header className="navbar"><div className="nav-inner"><Link href="/" className="brand"><span className="brand-icon"><CakeSlice size={25} strokeWidth={1.7}/></span><span><span className="brand-title">reddit <b>byummy</b></span><span className="brand-subtitle">version CAKEPARTY</span></span></Link><AuthNav/></div></header>
    <main className="signup-main"><Link href="/" className="back-link">Back to the feed</Link><section className="post-card signup-card">
      {createdName && currentUser ? <div className="signup-success" role="status"><span className="signup-success-icon"><Check size={27}/></span><h1 className="form-title">You’re in, {createdName}.</h1><p>Your account is ready and you’re signed in.</p><p className="form-caption">Your session is saved in this browser. You can start posting now.</p><button className="primary-button" onClick={continueToApp}>Continue</button></div> : accountCreated ? <><h1 className="form-title">Your account is ready.</h1><p className="data-error" role="alert">{error}</p><button className="primary-button" onClick={loginLink}>Sign In</button></> : currentUser ? <><h1 className="form-title">You’re already signed in.</h1><p className="form-caption">Welcome back, {currentUser.name.trim() || currentUser.email}.</p><button className="primary-button" onClick={continueToApp}>Continue</button></> : <>
        <span className="signup-eyebrow">A SLICE OF THE INTERNET</span><h1 className="form-title">Join the party.</h1><p className="form-caption">Create your CAKEPARTY account.</p>
        <form className="content-form" onSubmit={submit} aria-busy={pending}>
          <label htmlFor="signup-name">Name</label><input id="signup-name" name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required maxLength={128} disabled={pending} placeholder="What should we call you?"/>
          <label htmlFor="signup-email">Email</label><input id="signup-email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} required maxLength={320} disabled={pending} placeholder="you@example.com"/>
          <label htmlFor="signup-password">Password</label><input id="signup-password" name="password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={256} disabled={pending} aria-describedby="password-help"/>
          <p className="signup-help" id="password-help">Use 8–256 characters.</p>
          <label htmlFor="signup-confirmation">Confirm password</label><input id="signup-confirmation" name="confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} required minLength={8} maxLength={256} disabled={pending} aria-invalid={Boolean(error && password !== confirmation)}/>
          {error && <p className="data-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={pending || !name.trim() || !email.trim() || !password || !confirmation}>{pending ? 'Creating your account…' : 'Create account'}</button>
        </form>
        <p className="auth-footer">Already have an account? <Link href="/login/" onClick={e => { e.preventDefault(); loginLink(); }}>Sign In</Link></p>
      </>}
    </section></main>
  </div>;
}
