// Desktop sign-in against the real API and database. The test plays two roles: the desktop app (AuthClient)
// and the web app (which, once the user is signed in there, calls /v1/auth/desktop/authorize).
// Needs Postgres from docker-compose and a built API (npm run build -w @interviewly/api).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { AuthClient, AuthError, challengeFor, makeVerifier } = require('../dist/main/auth-client.js');

const here = dirname(fileURLToPath(import.meta.url));
const apiMain = join(here, '..', '..', 'api', 'dist', 'main.js');
const PORT = 3900 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}`;
let api, log = '';

before(async () => {
  api = spawn(process.execPath, [apiMain], {
    env: {
      ...process.env, NODE_ENV: 'development', PORT: String(PORT), HOST: '127.0.0.1',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test',
      JWT_SECRET: 'desktop-test-secret-that-is-long-enough-123456', DATA_KEY: Buffer.alloc(32, 9).toString('base64'),
      WEB_URL: 'http://localhost:3001', DEVICE_LIMIT: '2',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  api.stdout.on('data', (d) => (log += d));
  api.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${API}/health`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`API did not start:\n${log}`);
});
after(() => api?.kill());

const post = (path, body, token) => fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

/** Registers, verifies the email from the logged message, logs in on "the web", returns a web access token. */
async function webUser() {
  const email = `desk-${randomBytes(5).toString('hex')}@example.com`;
  const password = 'correct horse battery staple';
  assert.equal((await post('/v1/auth/register', { email, password, name: 'Desk Test', acceptTermsVersion: '2026-11' })).status, 201);
  let token;
  for (let i = 0; i < 50 && !token; i++) {
    const m = [...log.matchAll(/verify-email\?token=([A-Za-z0-9_-]+)/g)].pop();
    if (m && log.lastIndexOf(email) < log.lastIndexOf(m[0]) && log.includes(email)) token = m[1];
    else await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(token, 'verification email was logged');
  assert.ok((await post('/v1/auth/verify-email', { token })).ok);
  const r = await post('/v1/auth/login', { email, password });
  assert.equal(r.status, 200);
  return { email, web: (await r.json()).accessToken };
}

class MemoryStore { m = new Map(); async get(k) { return this.m.get(k) ?? null; } async set(k, v) { this.m.set(k, v); } async delete(k) { this.m.delete(k); } }

function desktop(store = new MemoryStore(), opened = []) {
  return {
    store, opened,
    client: new AuthClient({ apiUrl: API, webUrl: 'http://localhost:3001', store, device: { fingerprint: randomBytes(16).toString('hex'), platform: 'MACOS', appVersion: '0.1.0', label: 'Test Mac' }, openExternal: async (u) => { opened.push(u); } }),
  };
}

/** What the web approval page does with the query string the desktop app opened. */
async function approveOnWeb(openedUrl, webToken) {
  const q = new URL(openedUrl).searchParams;
  const r = await post('/v1/auth/desktop/authorize', {
    codeChallenge: q.get('challenge'), codeChallengeMethod: q.get('method'), state: q.get('state'),
    device: { fingerprint: q.get('fingerprint'), platform: q.get('platform'), appVersion: q.get('appVersion') ?? undefined, label: q.get('label') ?? undefined },
  }, webToken);
  assert.equal(r.status, 200, await r.clone().text());
  return (await r.json()).redirect;
}

test('PKCE challenge is the base64url SHA-256 of the verifier (RFC 7636 appendix B)', () => {
  assert.equal(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  assert.match(makeVerifier(), /^[A-Za-z0-9_-]{64}$/);
});

test('full sign-in: browser approval, deep link, token exchange, keychain, refresh, sign-out', async () => {
  const { email, web } = await webUser();
  const { client, store, opened } = desktop();
  const url = await client.start();
  assert.equal(opened[0], url);
  assert.match(url, /^http:\/\/localhost:3001\/desktop\/authorize\?/);
  assert.ok(!url.includes('verifier'), 'verifier never leaves the app');

  const redirect = await approveOnWeb(url, web);
  assert.match(redirect, /^interviewly:\/\/auth\?code=/);
  const me = await client.handleRedirect(redirect);
  assert.equal(me.email, email);
  const rt1 = await store.get('refresh-token');
  assert.ok(rt1);

  // A fresh app start restores the session from the stored refresh token and rotates it.
  const restarted = desktop(store).client;
  assert.equal((await restarted.me()).email, email);
  const rt2 = await store.get('refresh-token');
  assert.notEqual(rt2, rt1);

  // The same code cannot be used twice.
  await assert.rejects(client.handleRedirect(redirect), (e) => e instanceof AuthError && e.code === 'STATE_MISMATCH');

  await restarted.signOut();
  assert.equal(await store.get('refresh-token'), null);
  assert.equal(await restarted.accessToken(), null);
  // The revoked refresh token is refused by the server.
  assert.equal((await post('/v1/auth/refresh', { refreshToken: rt2 })).status, 401);
});

test('a redirect with the wrong state is refused before any network call', async () => {
  const { web } = await webUser();
  const a = desktop(), b = desktop();
  await a.client.start();
  const urlB = await b.client.start();
  const redirectForB = await approveOnWeb(urlB, web);
  await assert.rejects(a.client.handleRedirect(redirectForB), (e) => e.code === 'STATE_MISMATCH');
  await assert.rejects(a.client.handleRedirect('https://evil.example/auth?code=x&state=y'), (e) => e.code === 'BAD_REDIRECT');
  // B can still complete its own sign-in.
  assert.ok((await b.client.handleRedirect(redirectForB)).email);
});

test('a stolen code is useless without the verifier', async () => {
  const { web } = await webUser();
  const { client } = desktop();
  const redirect = await approveOnWeb(await client.start(), web);
  const code = new URL(redirect).searchParams.get('code');
  const r = await post('/v1/auth/desktop/token', { code, codeVerifier: makeVerifier() });
  assert.equal(r.status, 401);
});

test('concurrent token requests share a single refresh', async () => {
  const { web } = await webUser();
  const { client, store } = desktop();
  await client.handleRedirect(await approveOnWeb(await client.start(), web));
  const restarted = desktop(store).client;
  const tokens = await Promise.all([restarted.accessToken(), restarted.accessToken(), restarted.accessToken()]);
  assert.equal(new Set(tokens).size, 1);
  // Had they refreshed separately, reuse detection would have revoked the family.
  assert.ok((await restarted.me()).email);
});

test('reuse of an old refresh token signs the app out', async () => {
  const { web } = await webUser();
  const { client, store } = desktop();
  await client.handleRedirect(await approveOnWeb(await client.start(), web));
  const old = await store.get('refresh-token');
  await desktop(store).client.accessToken(); // rotates
  // Someone replays the old token: the server revokes the whole family.
  assert.equal((await post('/v1/auth/refresh', { refreshToken: old })).status, 401);
  const app = desktop(store).client;
  assert.equal(await app.accessToken(), null);
  assert.equal(await store.get('refresh-token'), null);
});
