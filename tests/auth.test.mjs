import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function loadAuth({ configured = true, create = async args => ({ $id: args.userId, name: args.name }), get = async () => ({ $id: 'account-123', name: 'Cake Fan', email: 'cake@example.com' }), sessionCreate = async () => ({ $id: 'saved-session' }), sessionDelete = async () => ({}) } = {}) {
  const calls = [];
  const sessions = [];
  const deletedSessions = [];
  const steps = [];
  let accountReads = 0;
  class Client { setEndpoint() { return this; } setProject() { return this; } }
  class Account {
    create(args) { steps.push('create'); calls.push(args); return create(args); }
    get() { steps.push('get'); accountReads++; return get(); }
    createEmailPasswordSession(args) { steps.push('session'); sessions.push(args); return sessionCreate(args); }
    deleteSession(args) { steps.push('logout'); deletedSessions.push(args); return sessionDelete(args); }
  }
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL('../lib/auth.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports,
    process: { env: configured ? { NEXT_PUBLIC_APPWRITE_ENDPOINT: 'https://example.test/v1', NEXT_PUBLIC_APPWRITE_PROJECT_ID: 'test' } : {} },
    require: () => ({ Client, Account, ID: { unique: () => 'new-user-id' } }),
  });
  return { api: module.exports, calls, sessions, deletedSessions, steps, accountReads: () => accountReads };
}

test('signup creates an account then establishes and verifies a persistent session', async () => {
  const { api, calls, sessions, steps } = loadAuth();
  const user = await api.signUp('  Cake Fan  ', '  cake@example.com  ', '  long password!  ');
  assert.equal(user.$id, 'account-123');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'Cake Fan');
  assert.equal(calls[0].email, 'cake@example.com');
  assert.equal(calls[0].password, '  long password!  ');
  assert.deepEqual(steps, ['create', 'session', 'get']);
  assert.equal(sessions[0].email, 'cake@example.com');
  assert.equal(sessions[0].password, '  long password!  ');
  assert.equal('duration' in sessions[0], false);
});

test('existing accounts sign in without registration and can be restored with account.get', async () => {
  const { api, calls, sessions, accountReads } = loadAuth();
  assert.equal((await api.signIn(' cake@example.com ', '  password123  ')).$id, 'account-123');
  assert.equal(calls.length, 0);
  assert.equal(sessions[0].password, '  password123  ');
  assert.equal((await api.getCurrentUser()).$id, 'account-123');
  assert.equal(accountReads(), 2);
});

test('signup reports account creation separately if automatic login fails', async () => {
  const { api, calls } = loadAuth({ sessionCreate: async () => { throw { code: 500 }; } });
  await assert.rejects(api.signUp('Cake Fan', 'cake@example.com', 'password123'), error => error.accountCreated && /account was created/.test(error.message));
  assert.equal(calls.length, 1);
});

test('login failures do not claim the user is authenticated', async () => {
  const invalid = { code: 401, type: 'user_invalid_credentials' };
  const { api, accountReads } = loadAuth({ sessionCreate: async () => { throw invalid; } });
  await assert.rejects(api.signIn('cake@example.com', 'wrong-password'), error => error === invalid);
  assert.equal(accountReads(), 0);
  assert.match(api.authErrorMessage(invalid), /didn’t match/);
});

test('an existing session is reused only for the matching account', async () => {
  const { api } = loadAuth({ sessionCreate: async () => { throw { type: 'user_session_already_exists' }; } });
  assert.equal((await api.signIn('cake@example.com', 'password123')).$id, 'account-123');
  await assert.rejects(api.signIn('someoneelse@example.com', 'password123'), /Another account/);
});

test('signout deletes only the current device session and tolerates expired sessions', async () => {
  const { api, deletedSessions } = loadAuth();
  await api.signOut();
  assert.equal(deletedSessions[0].sessionId, 'current');
  const expired = loadAuth({ sessionDelete: async () => { throw { code: 401 }; } });
  await expired.api.signOut();
  const failed = loadAuth({ sessionDelete: async () => { throw { code: 500 }; } });
  await assert.rejects(failed.api.signOut(), error => error.code === 500);
});

test('return destinations stay inside this app', () => {
  const { api } = loadAuth();
  assert.equal(api.safeNextPath('/submit/'), '/submit/');
  assert.equal(api.safeNextPath('/post/123/#comments'), '/post/123/#comments');
  for (const value of [null, 'https://example.com', '//example.com', '/\\example.com', '/\r\nexample.com']) {
    assert.equal(api.safeNextPath(value), '/');
  }
});

test('current user is read through account.get for every submission', async () => {
  const { api, accountReads } = loadAuth();
  assert.equal((await api.requireCurrentUser()).$id, 'account-123');
  await api.requireCurrentUser();
  assert.equal(accountReads(), 2);
});

test('every failed account.get is logged out and prevents submission', async () => {
  const { api } = loadAuth({ get: async () => { throw { code: 401 }; } });
  await assert.rejects(api.requireCurrentUser(), /Please sign in/);
  for (const failure of [{ code: 403 }, { code: 503 }, new TypeError('Network unavailable')]) {
    const failed = loadAuth({ get: async () => { throw failure; } });
    assert.equal(await failed.api.getCurrentUser(), null);
    await assert.rejects(failed.api.requireCurrentUser(), /Please sign in/);
  }
  const missingId = loadAuth({ get: async () => null });
  await assert.rejects(missingId.api.requireCurrentUser(), /Please sign in/);
});

test('invalid signup input never reaches Appwrite', async () => {
  const { api, calls } = loadAuth();
  await assert.rejects(api.signUp(' ', 'cake@example.com', 'password123'), /name/);
  await assert.rejects(api.signUp('Cake', 'invalid-email', 'password123'), /email/);
  await assert.rejects(api.signUp('Cake', 'cake@example.com', 'short'), /password/);
  await assert.rejects(api.signUp('Cake', 'cake@example.com', 'x'.repeat(257)), /password/);
  assert.equal(calls.length, 0);
});

test('missing project settings prevent signup without requiring database settings', async () => {
  const { api, calls } = loadAuth({ configured: false });
  await assert.rejects(api.signUp('Cake', 'cake@example.com', 'password123'), /isn’t configured/);
  assert.equal(calls.length, 0);
});

test('signup errors explain duplicates and throttling without exposing server details', async () => {
  const { api } = loadAuth({ create: async () => { throw { code: 409, message: 'server details' }; } });
  await assert.rejects(api.signUp('Cake', 'cake@example.com', 'password123'), error => error.code === 409);
  assert.match(api.signupErrorMessage({ code: 409 }), /already exists/);
  assert.match(api.signupErrorMessage({ code: 429 }), /wait/);
  assert.match(api.signupErrorMessage({ code: 0 }), /connect/);
  assert.equal(api.signupErrorMessage({ code: 500, message: 'private server details' }).includes('private server details'), false);
});
