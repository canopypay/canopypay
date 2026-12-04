import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Canopy',
    short_name: 'Canopy',
    description: 'Budgets for AI agents, enforced along their ENS names.',
    start_url: '/',
    display: 'standalone',
    theme_color: '#f6f6f6',
    background_color: '#f6f6f6',
    icons: [
      { src: '/logo-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/logo-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
