import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { Query } from 'appwrite';

// Exercise the data layer without credentials or writes to a real project.
function load(overrides = {}, configured = true) {
  const calls = [];
  let sessionReads = 0;
  class Client { setEndpoint() { return this; } setProject() { return this; } }
  class TablesDB {
    async listRows(args) { calls.push(args); return overrides.listRows(args); }
    async createRow(args) { calls.push(args); return overrides.createRow(args); }
    async getRow(args) { calls.push(args); return overrides.getRow(args); }
  }
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL('../lib/appwrite.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(code, {
    module, exports: module.exports,
    process: { env: configured ? { NEXT_PUBLIC_APPWRITE_ENDPOINT: 'https://example.test/v1', NEXT_PUBLIC_APPWRITE_PROJECT_ID: 'test', NEXT_PUBLIC_APPWRITE_DATABASE_ID: 'cakeparty' } : {} },
    require: name => name === './auth' ? {
      requireCurrentUser: async () => {
        sessionReads++;
        return overrides.requireCurrentUser ? overrides.requireCurrentUser() : { $id: 'account-123', name: 'Cake Fan', email: 'cake@example.com' };
      },
    } : ({ Client, TablesDB, Query, ID: { unique: () => 'unique-test-id' } }),
  });
  return { api: module.exports, calls, sessionReads: () => sessionReads };
}

test('feed follows pagination beyond 100 posts and includes actual comment totals', async () => {
  let page = 0;
  const { api, calls } = load({ listRows: async args => {
    if (args.tableId === 'comments') return { rows: [], total: 7 };
    const length = page++ === 0 ? 100 : 2;
    return { rows: Array.from({ length }, (_, i) => ({ $id: `post-${(page - 1) * 100 + i}`, title: 'A real record' })), total: 102 };
  } });
  const posts = await api.listPosts();
  assert.equal(posts.length, 102);
  assert.equal(posts[101].commentCount, 7);
  assert.ok(calls[1].queries.some(q => JSON.parse(q).method === 'cursorAfter'));
});

test('new posts use the current account, trim content, and start at zero votes', async () => {
  const { api, calls } = load({ createRow: async args => ({ $id: args.rowId, ...args.data }) });
  const result = await api.createPost('  A conversation  ', '  Hello everyone  ');
  assert.equal(result.title, 'A conversation');
  assert.equal(result.content, 'Hello everyone');
  assert.equal(result.authorId, 'account-123');
  assert.equal(result.authorName, 'Cake Fan');
  assert.equal(result.voteCount, 0);
  assert.ok(Number.isFinite(Date.parse(result.createdAt)));
  assert.equal(calls[0].tableId, 'posts');
  await assert.rejects(api.createPost('   ', 'content'), /title/);
  await assert.rejects(api.createPost('title', 'x'.repeat(10001)), /10,000/);
  assert.equal(calls.length, 1);
});

test('new comments use the account ID and fall back to email when the name is blank', async () => {
  const { api, calls } = load({
    requireCurrentUser: async () => ({ $id: 'account-456', name: '   ', email: 'reader@example.com' }),
    getRow: async () => ({ $id: 'parent-post' }),
    createRow: async args => ({ $id: args.rowId, ...args.data }),
  });
  const comment = await api.createComment('parent-post', '  A real comment  ');
  assert.equal(comment.authorId, 'account-456');
  assert.equal(comment.authorName, 'reader@example.com');
  assert.equal(comment.content, 'A real comment');
  assert.equal(comment.postId, 'parent-post');
  assert.equal(calls[1].tableId, 'comments');
});

test('both submissions stop before database access when the session is missing or cannot be checked', async () => {
  for (const message of ['Please sign in before creating a post or comment.', 'Network unavailable']) {
    const { api, calls, sessionReads } = load({ requireCurrentUser: async () => { throw new Error(message); } });
    await assert.rejects(api.createPost('Title', 'Content'), { message });
    await assert.rejects(api.createComment('parent-post', 'Comment'), { message });
    assert.equal(sessionReads(), 2);
    assert.equal(calls.length, 0);
  }
});

test('each submission reads the current account again after account switching or sign-out', async () => {
  let user = { $id: 'account-1', name: 'First reader', email: 'first@example.com' };
  const { api, sessionReads } = load({
    requireCurrentUser: async () => { if (!user) throw new Error('Please sign in.'); return user; },
    getRow: async () => ({ $id: 'parent-post' }),
    createRow: async args => ({ $id: args.rowId, ...args.data }),
  });
  assert.equal((await api.createPost('Title', 'Content')).authorId, 'account-1');
  user = { $id: 'account-2', name: 'Second reader', email: 'second@example.com' };
  assert.equal((await api.createComment('parent-post', 'Comment')).authorId, 'account-2');
  user = null;
  await assert.rejects(api.createPost('Title', 'Content'), /sign in/);
  assert.equal(sessionReads(), 3);
});

test('comments are filtered to the requested post and paginated', async () => {
  let page = 0;
  const { api, calls } = load({ listRows: async () => ({ rows: Array.from({ length: page++ === 0 ? 100 : 1 }, (_, i) => ({ $id: `${page}-${i}` })), total: 101 }) });
  const comments = await api.listComments('wanted-post');
  assert.equal(comments.length, 101);
  for (const call of calls) {
    const filter = call.queries.map(JSON.parse).find(q => q.method === 'equal');
    assert.equal(filter.attribute, 'postId');
    assert.equal(filter.values[0], 'wanted-post');
  }
});

test('a failed parent lookup prevents creating an orphaned comment', async () => {
  let wrote = false;
  const { api } = load({ getRow: async () => { throw new Error('missing parent'); }, createRow: async () => { wrote = true; } });
  await assert.rejects(api.createComment('missing', 'My comment'), /missing parent/);
  assert.equal(wrote, false);
});

test('missing configuration and API errors surface without mock fallback', async () => {
  const { api } = load({}, false);
  await assert.rejects(api.listPosts(), /isn’t connected/);
  assert.match(api.errorMessage({ code: 403 }), /denied access/);
  assert.match(api.errorMessage({ code: 404 }), /could not be found/);
});
