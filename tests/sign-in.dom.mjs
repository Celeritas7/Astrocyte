import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test/Astrocyte/', pretendToBeVisual: true });
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[k] = dom.window[k];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.scrollTo = () => {}; dom.window.matchMedia = () => ({ matches: false });
let calls = 0; globalThis.fetch = async () => { calls++; throw new TypeError('offline'); };
await build({ entryPoints: ['src/App.tsx'], outfile: 'tests/.sign-in-test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' }, define: { 'import.meta.env.BASE_URL': '"/Astrocyte/"', 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' } });
const React = await import('react'); const { act } = React; const { createRoot } = await import('react-dom/client');
const { default: App } = await import('./.sign-in-test.mjs');
await unlink('tests/.sign-in-test.mjs');
const show = async () => { const r = createRoot(document.getElementById('root')); await act(async () => { r.render(React.createElement(App)); await new Promise((ok) => setTimeout(ok, 150)); }); return r; };
const has = (t) => document.body.textContent.includes(t);

let root = await show();
assert.equal(document.querySelector('h1').textContent, 'Sign in');
assert.ok(has('Continue with Google') && has('Email me a sign-in link'));
assert.equal(document.querySelector('nav'), null, 'no tabs behind the barrier'); assert.ok(!has('One small change today'));
assert.equal(calls, 0, 'nothing is requested before signing in');
await act(() => root.unmount());

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (exp) => JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u', exp })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: 'u' } });
// Offline with an expired token and no saved stays: still in, not locked out of the habits.
localStorage.setItem('astrocyte.auth', session(1));
root = await show();
assert.ok(document.querySelector('nav')); assert.ok(has('One small change today')); assert.ok(!has('Continue with Google'));
// Signing out is on Mirror → Account.
await act(async () => [...document.querySelectorAll('nav button')].find((b) => b.textContent === 'Mirror').click());
await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Account')).click());
await act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent === 'Sign out').click(); await new Promise((ok) => setTimeout(ok, 3200)); });
assert.equal(document.querySelector('h1').textContent, 'Sign in', 'signing out returns to the barrier, offline too');
assert.equal(localStorage.getItem('astrocyte.auth'), null);
console.log('PASS: sign-in screen before the app, no request while signed out, a stored session opens it offline.');
process.exit(0);
