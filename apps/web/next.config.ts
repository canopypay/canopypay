import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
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
