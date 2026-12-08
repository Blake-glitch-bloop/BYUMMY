import { Account, Client, ID } from 'appwrite';

let account: Account | undefined;

function getAccount() {
  if (account) return account;
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
  const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
  if (!endpoint || !projectId) {
    throw new Error('Authentication isn’t configured. Add the Appwrite endpoint and project ID, then restart the app.');
  }
  account = new Account(new Client().setEndpoint(endpoint).setProject(projectId));
  return account;
}

export async function getCurrentUser() {
  try {
    const user = await getAccount().get();
    return user?.$id ? user : null;
  } catch {
    // Any failed account lookup is a logged-out state for the UI.
    return null;
  }
}

export async function requireCurrentUser() {
  // Read the current session for each submission; never reuse a cached user.
  const user = await getCurrentUser();
  if (!user?.$id) {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('cakeparty-session-expired'));
    throw new Error('Please sign in before creating a post or comment.');
  }
  return user;
}

export async function signIn(email: string, password: string) {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) throw new Error('Enter your email and password.');
  try {
    // Appwrite persists this session using its cookies and browser fallback.
    // Leave duration unset to use the project's normal persistent session length.
    await getAccount().createEmailPasswordSession({ email: cleanEmail, password });
  } catch (error) {
    if ((error as { type?: string })?.type !== 'user_session_already_exists') throw error;
    const current = await getCurrentUser();
    if (current && current.email.toLowerCase() === cleanEmail.toLowerCase()) return current;
    throw new Error('Another account is already signed in. Sign out before switching accounts.');
  }
  return requireCurrentUser();
}

export async function signOut() {
  try { await getAccount().deleteSession({ sessionId: 'current' }); }
  catch (error) { if ((error as { code?: number })?.code !== 401) throw error; }
}

export class AccountCreatedError extends Error {
  readonly accountCreated = true;
  constructor() {
    super('Your account was created, but automatic sign-in didn’t finish. Sign in with your new email and password.');
  }
}

export async function signUp(name: string, email: string, password: string) {
  const cleanName = name.trim();
  const cleanEmail = email.trim();
  if (!cleanName || cleanName.length > 128) throw new Error('Enter a name between 1 and 128 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 320) throw new Error('Enter a valid email address.');
  if (password.length < 8 || password.length > 256) throw new Error('Use a password between 8 and 256 characters.');
  await getAccount().create({ userId: ID.unique(), name: cleanName, email: cleanEmail, password });
  try { return await signIn(cleanEmail, password); }
  catch { throw new AccountCreatedError(); }
}

export function safeNextPath(value: string | null) {
  return value?.startsWith('/') && !value.startsWith('//') && !/[\\\r\n]/.test(value) ? value : '/';
}

export function authErrorMessage(error: unknown) {
  const { code, type } = (error || {}) as { code?: number; type?: string };
  if (code === 401 || type === 'user_invalid_credentials') return 'That email and password didn’t match. Please try again.';
  if (code === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (code === 0 || error instanceof TypeError) return 'Couldn’t connect to Appwrite. Check your connection and try again.';
  if (code === 403) return 'Sign-in isn’t available for this account. Check the Appwrite Auth settings.';
  if (error instanceof Error && !('code' in error)) return error.message;
  return 'Couldn’t complete the request. Please try again.';
}

export function signupErrorMessage(error: unknown) {
  const { code, type } = (error || {}) as { code?: number; type?: string };
  if (code === 409) return 'An account with this email already exists.';
  if (code === 429) return 'Too many signup attempts. Please wait a moment and try again.';
  if (code === 401 || code === 403) return 'Email and password signup isn’t available. Check the project’s Appwrite Auth settings.';
  if (type === 'user_password_dictionary') return 'Choose a less common password.';
  if (type === 'user_password_personal_data') return 'Choose a password that doesn’t include your name or email.';
  if (code === 0 || error instanceof TypeError) return 'Couldn’t connect to Appwrite. Check your connection and try again.';
  if (error instanceof Error && !('code' in error)) return error.message;
  if (code === 400) return 'Check your email and password. Appwrite may require a stronger password.';
  return 'We couldn’t create your account. Please try again.';
}
