// Desktop sign-in with PKCE (RFC 7636) through the system browser, with no Electron imports so it can be
// tested against the real API. Flow:
//   1. start(): create verifier, challenge and state; open WEB_URL/desktop/authorize in the browser.
//   2. The signed-in web app calls POST /v1/auth/desktop/authorize and redirects to interviewly://auth?code&state.
//   3. handleRedirect(): check state, exchange code + verifier at POST /v1/auth/desktop/token.
// The refresh token is kept by a SecretStore (OS keychain-backed in the app); the access token stays in memory.
import { createHash, randomBytes } from 'node:crypto';

export interface SecretStore { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; delete(key: string): Promise<void> }
export interface DeviceInfo { fingerprint: string; platform: 'WINDOWS' | 'MACOS'; osVersion?: string; appVersion?: string; label?: string }
export interface Me { id: string; email: string; name: string | null; emailVerified: boolean }

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class AuthError extends Error { constructor(readonly code: string, message: string) { super(message); } }

const b64url = (b: Buffer) => b.toString('base64url');
export const makeVerifier = () => b64url(randomBytes(48));
export const challengeFor = (verifier: string) => b64url(createHash('sha256').update(verifier).digest());

const REFRESH_KEY = 'refresh-token';

export class AuthClient {
  private pending: { verifier: string; state: string; createdAt: number } | null = null;
  private access: { token: string; expiresAt: number } | null = null;
  private refreshing: Promise<string | null> | null = null;

  constructor(private readonly opts: {
    apiUrl: string;
    webUrl: string;
    device: DeviceInfo;
    store: SecretStore;
    openExternal: (url: string) => Promise<void>;
    fetch?: Fetch;
    now?: () => number;
  }) {}

  private get f(): Fetch { return this.opts.fetch ?? (globalThis.fetch as unknown as Fetch); }
  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  /** Opens the browser to approve sign-in. Returns the URL opened (useful for tests and logs). */
  async start(): Promise<string> {
    const verifier = makeVerifier();
    const state = b64url(randomBytes(16));
    this.pending = { verifier, state, createdAt: this.now() };
    const q = new URLSearchParams({
      challenge: challengeFor(verifier), method: 'S256', state,
      fingerprint: this.opts.device.fingerprint, platform: this.opts.device.platform,
      ...(this.opts.device.appVersion ? { appVersion: this.opts.device.appVersion } : {}),
      ...(this.opts.device.label ? { label: this.opts.device.label } : {}),
    });
    const url = `${this.opts.webUrl.replace(/\/$/, '')}/desktop/authorize?${q}`;
    await this.opts.openExternal(url);
    return url;
  }

  /** Handles interviewly://auth?code=...&state=... from the operating system. */
  async handleRedirect(rawUrl: string): Promise<Me> {
    let u: URL;
    try { u = new URL(rawUrl); } catch { throw new AuthError('BAD_REDIRECT', 'The sign-in link was not valid.'); }
    if (u.protocol !== 'interviewly:' || u.hostname !== 'auth') throw new AuthError('BAD_REDIRECT', 'The sign-in link was not valid.');
    const code = u.searchParams.get('code'), state = u.searchParams.get('state');
    const p = this.pending;
    if (!p || !code || !state || state !== p.state) throw new AuthError('STATE_MISMATCH', 'This sign-in link was not started from this app. Click "Sign in" again.');
    if (this.now() - p.createdAt > 10 * 60_000) { this.pending = null; throw new AuthError('EXPIRED', 'The sign-in took too long. Click "Sign in" again.'); }
    this.pending = null;
    const r = await this.f(`${this.opts.apiUrl}/v1/auth/desktop/token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, codeVerifier: p.verifier }) });
    if (!r.ok) throw new AuthError('EXCHANGE_FAILED', (await r.json().catch(() => ({})))?.detail ?? 'Sign-in failed. Try again.');
    await this.saveTokens(await r.json());
    return this.me();
  }

  /** Returns a valid access token, refreshing it if needed; null when signed out. Concurrent calls share one refresh. */
  async accessToken(): Promise<string | null> {
    if (this.access && this.access.expiresAt - 30_000 > this.now()) return this.access.token;
    if (!this.refreshing) this.refreshing = this.refresh().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  private async refresh(): Promise<string | null> {
    const refreshToken = await this.opts.store.get(REFRESH_KEY);
    if (!refreshToken) return null;
    const r = await this.f(`${this.opts.apiUrl}/v1/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
    if (r.status === 401) { await this.clear(); return null; }
    if (!r.ok) throw new AuthError('REFRESH_FAILED', 'Could not reach Interviewly. Check your connection.');
    const t = await r.json();
    await this.saveTokens(t);
    return t.accessToken as string;
  }

  async me(): Promise<Me> {
    const token = await this.accessToken();
    if (!token) throw new AuthError('SIGNED_OUT', 'Sign in to continue.');
    const r = await this.f(`${this.opts.apiUrl}/v1/me`, { headers: { authorization: `Bearer ${token}` } });
    if (r.status === 401) { await this.clear(); throw new AuthError('SIGNED_OUT', 'Sign in again.'); }
    if (!r.ok) throw new AuthError('ME_FAILED', 'Could not load your account.');
    return r.json();
  }

  async signOut() {
    const refreshToken = await this.opts.store.get(REFRESH_KEY);
    if (refreshToken) await this.f(`${this.opts.apiUrl}/v1/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken }) }).catch(() => undefined);
    await this.clear();
  }

  private async saveTokens(t: { accessToken: string; refreshToken: string; expiresIn: number }) {
    this.access = { token: t.accessToken, expiresAt: this.now() + t.expiresIn * 1000 };
    await this.opts.store.set(REFRESH_KEY, t.refreshToken);
  }

  private async clear() { this.access = null; await this.opts.store.delete(REFRESH_KEY); }
}
