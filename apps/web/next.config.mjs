// Security headers for every page. Scripts and styles come only from this site; the API is called from
// the server, so the browser needs no connection to it.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  // Mock interviews stream the microphone straight to the API's WebSocket (set at build time).
  "connect-src 'self'" + (process.env.NEXT_PUBLIC_API_WS_ORIGIN ? ` ${process.env.NEXT_PUBLIC_API_WS_ORIGIN}` : '') + (process.env.NODE_ENV === 'development' ? ' ws:' : ''),
  "media-src 'self' blob: mediastream:",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  experimental: { serverActions: { bodySizeLimit: '6mb' } },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
      ],
    }];
  },
};
