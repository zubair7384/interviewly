// Runs before signed-in pages: refreshes the access token shortly before it expires (rotating the refresh
// token), and sends signed-out visitors of /app pages to sign in. New cookies are set on both the request
// (so this render sees them) and the response (so the browser keeps them).
import { NextResponse, type NextRequest } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3000';
const ACCESS = 'iv_at', REFRESH = 'iv_rt', EXPIRES = 'iv_exp';

export async function proxy(req: NextRequest) {
  const refresh = req.cookies.get(REFRESH)?.value;
  const exp = Number(req.cookies.get(EXPIRES)?.value ?? 0);
  const hasAccess = Boolean(req.cookies.get(ACCESS)?.value);
  const needsAuth = ['/app', '/desktop', '/admin'].some((p) => req.nextUrl.pathname.startsWith(p));

  if (refresh && (!hasAccess || exp - Date.now() < 60_000)) {
    try {
      const r = await fetch(`${API_URL}/v1/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }), cache: 'no-store' });
      if (r.ok) {
        const t = await r.json() as { accessToken: string; refreshToken: string; expiresIn: number };
        const expires = String(Date.now() + t.expiresIn * 1000);
        req.cookies.set(ACCESS, t.accessToken);
        req.cookies.set(REFRESH, t.refreshToken);
        req.cookies.set(EXPIRES, expires);
        const res = NextResponse.next({ request: req });
        const base = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
        res.cookies.set(ACCESS, t.accessToken, { ...base, maxAge: t.expiresIn });
        res.cookies.set(REFRESH, t.refreshToken, { ...base, maxAge: 30 * 24 * 3600 });
        res.cookies.set(EXPIRES, expires, { ...base, maxAge: 30 * 24 * 3600 });
        return res;
      }
      if (r.status === 401) {
        const res = needsAuth ? signIn(req) : NextResponse.next();
        for (const n of [ACCESS, REFRESH, EXPIRES]) res.cookies.delete(n);
        return res;
      }
    } catch { /* API unreachable: let the page show its own error */ }
  }
  if (needsAuth && !hasAccess && !refresh) return signIn(req);
  return NextResponse.next();
}

function signIn(req: NextRequest) {
  const url = new URL('/signin', req.url);
  url.searchParams.set('next', req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/app/:path*', '/desktop/:path*', '/admin/:path*', '/admin', '/signin'] };
