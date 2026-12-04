import './globals.css';

import type { Metadata } from 'next';
import { Bodoni_Moda, Geist_Mono, Jost } from 'next/font/google';
import type { ReactNode } from 'react';

import { SiteHeader } from '@/components/site-header';
import { Web3Provider } from '@/components/web3-provider';

const jost = Jost({ variable: '--font-jost', subsets: ['latin'] });
const bodoni = Bodoni_Moda({ variable: '--font-bodoni', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Canopy',
  description: 'Budgets for AI agents, enforced along their ENS names.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${jost.variable} ${bodoni.variable} ${geistMono.variable} antialiased`}
    >
      <body className="font-sans text-ink">
        <Web3Provider>
          <SiteHeader />
          {children}
        </Web3Provider>
      </body>
    </html>
  );
}
