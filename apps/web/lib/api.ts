// Server-side access to the Interviewly API. Tokens live in httpOnly cookies and never reach browser
// JavaScript: pages and server actions call the API from the Next.js server with the access token.
import 'server-only';
import { cookies, headers as requestHeaders } from 'next/headers';

export const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3000';
export const COOKIE = { access: 'iv_at', refresh: 'iv_rt', expires: 'iv_exp' } as const;

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fields: { path: string; message: string }[] = []) { super(message); }
}

export interface TokenPair { accessToken: string; refreshToken: string; expiresIn: number }

const secure = process.env.NODE_ENV === 'production';

/** Stores a new token pair (server actions and route handlers only). */
export async function saveTokens(t: TokenPair) {
  const jar = await cookies();
  const base = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' };
  jar.set(COOKIE.access, t.accessToken, { ...base, maxAge: t.expiresIn });
  jar.set(COOKIE.refresh, t.refreshToken, { ...base, maxAge: 30 * 24 * 3600 });
  jar.set(COOKIE.expires, String(Date.now() + t.expiresIn * 1000), { ...base, maxAge: 30 * 24 * 3600 });
}

export async function clearTokens() {
  const jar = await cookies();
  for (const name of Object.values(COOKIE)) jar.delete(name);
}

/** Calls the API with the signed-in user's access token (refreshed by proxy.ts before it expires). */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown; auth?: boolean; raw?: BodyInit; headers?: Record<string, string> } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  // Pass the visitor's address on, so the API rate-limits per person rather than per web server. The last
  // X-Forwarded-For entry is the one our own load balancer (or Next.js itself) added; earlier entries can
  // be forged by the client.
  const h = await requestHeaders();
  const ip = h.get('x-forwarded-for')?.split(',').map((x) => x.trim()).filter(Boolean).at(-1) || h.get('x-real-ip') || '';
  if (ip) headers['x-forwarded-for'] = ip;
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.auth !== false) {
    const token = (await cookies()).get(COOKIE.access)?.value;
    if (token) headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, { method: init.method ?? (init.body !== undefined || init.raw ? 'POST' : 'GET'), headers, body: init.raw ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined), cache: 'no-store' });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, json?.code ?? 'ERROR', json?.detail ?? 'Something went wrong. Try again.', json?.errors ?? []);
  return json as T;
}

export interface Me { id: string; email: string; name: string | null; emailVerified: boolean; role: string; mfaEnabled: boolean }

/** The signed-in user, or null. */
export async function currentUser(): Promise<Me | null> {
  if (!(await cookies()).get(COOKIE.access)) return null;
  try { return await api<Me>('/v1/me'); } catch { return null; }
}
