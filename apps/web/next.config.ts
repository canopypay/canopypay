import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  // A page that asks for wallet signatures must never load inside someone else's frame.
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]),
  partialPrefetching: true,
  // The SDK ships as TypeScript source.
  transpilePackages: ['@canopypay/sdk', '@canopypay/agents'],
  // canopypay.site serves the landing page; app.canopypay.site serves the dashboard.
  rewrites: () =>
    Promise.resolve({
      beforeFiles: [
        {
          source: '/',
          has: [{ type: 'host', value: 'canopypay.site' }],
          destination: '/landing.html',
        },
      ],
      afterFiles: [],
      fallback: [],
    }),
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
};

export default nextConfig;
