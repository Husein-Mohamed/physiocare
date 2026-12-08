import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';
// On Vercel the API is a separate deployment; building without its address would silently send
// every /api request to localhost, so fail the build instead.
if (process.env.VERCEL && !process.env.API_URL) {
  throw new Error('Set the API_URL environment variable (the API deployment, e.g. https://physiocare-api.vercel.app) before building.');
}
if (process.env.VERCEL && !/^https:\/\//.test(process.env.API_URL ?? '')) {
  throw new Error('API_URL must start with https:// on Vercel.');
}
const API_URL = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

/**
 * Content Security Policy. Everything (scripts, styles, fonts, API calls) comes from this origin.
 * 'unsafe-inline' scripts are needed for the pre-paint theme script and Next's inline data;
 * the policy still blocks scripts from other origins, framing, plugins and sending data elsewhere.
 * Dev mode adds what hot reload needs.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Hide the Next.js dev-tools badge (the "N" bubble) that sat over the sidebar in dev mode.
  devIndicators: false,
  // The browser tests build into their own folder so they never replace your real build.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    /**
     * Signed-in pages render only after the browser has loaded the session (AppShell shows a
     * skeleton until then), so on the server they are always "dropped" and the default
     * instant-navigation check can't validate them. Navigation inside the app is still
     * instant because the shell and session stay mounted. Validate only segments that opt in
     * with `export const instant`. Revisit if the session moves to the server.
     */
    instantInsights: { validationLevel: 'manual-warning' },
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  /**
   * The browser talks only to this origin; /api/* is proxied to the NestJS API.
   * Auth cookies are therefore first-party (SameSite=Lax works, no CORS preflights).
   */
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          // Browsers ignore HSTS over plain http, so it only matters once deployed behind HTTPS.
          ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
        ],
      },
    ];
  },
};

export default nextConfig;
