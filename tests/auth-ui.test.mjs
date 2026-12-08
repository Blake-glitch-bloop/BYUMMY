import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

function loadComponent(file, auth) {
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../components/${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const state = { loading: false, user: null, error: '', refresh: async () => {}, logout: async () => {}, ...auth };
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (name === 'react') return React;
    if (name === 'react/jsx-runtime') return jsxRuntime;
    if (name === 'next/link') return { __esModule: true, default: props => React.createElement('a', props) };
    if (name === 'next/navigation') return { useRouter: () => ({ push() {} }) };
    if (name === './auth-provider') return { useAuth: () => state };
    if (name === '@/lib/appwrite') return {};
    throw new Error(`Unexpected import: ${name}`);
  } });
  return module.exports;
}

test('navbar shows name and Sign Out only for an authenticated account', () => {
  const { AuthNav } = loadComponent('auth-nav.tsx', { user: { $id: 'user-1', name: 'Cake Reader', email: 'reader@example.com' } });
  const html = renderToStaticMarkup(React.createElement(AuthNav));
  assert.match(html, /Cake Reader/);
  assert.match(html, />Sign Out<\/button>/);
  assert.doesNotMatch(html, />Sign In<\/a>/);
});

test('navbar shows Sign In when logged out', () => {
  const { AuthNav } = loadComponent('auth-nav.tsx', {});
  const html = renderToStaticMarkup(React.createElement(AuthNav));
  assert.match(html, /href="\/login\/"/);
  assert.match(html, />Sign In<\/a>/);
  assert.doesNotMatch(html, /Sign Out/);
});

for (const name of ['NewPostForm', 'CommentForm']) {
  const props = name === 'CommentForm' ? { postId: 'post-123', onCreated() {} } : {};
  test(`${name} hides form fields and offers sign-in to logged-out visitors`, () => {
    const components = loadComponent('post-forms.tsx', {});
    const html = renderToStaticMarkup(React.createElement(components[name], props));
    assert.match(html, /Sign in to post\./);
    assert.match(html, /href="\/login\/\?next=/);
    assert.doesNotMatch(html, /<form|<input|<textarea/);
  });
  test(`${name} renders its form for an authenticated account`, () => {
    const components = loadComponent('post-forms.tsx', { user: { $id: 'user-1', name: 'Cake Reader', email: 'reader@example.com' } });
    const html = renderToStaticMarkup(React.createElement(components[name], props));
    assert.match(html, /<form/);
    assert.match(html, /<textarea/);
    assert.match(html, /Cake Reader/);
    assert.doesNotMatch(html, /Sign in to post\./);
  });
  test(`${name} keeps the form hidden while checking account.get`, () => {
    const components = loadComponent('post-forms.tsx', { loading: true });
    const html = renderToStaticMarkup(React.createElement(components[name], props));
    assert.match(html, /Checking your sign-in/);
    assert.doesNotMatch(html, /<form|<input|<textarea/);
  });
}
