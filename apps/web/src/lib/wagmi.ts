import { sepoliaTransport } from '@canopypay/sdk';
import { getDefaultConfig } from 'connectkit';
import { createConfig } from 'wagmi';
import { sepolia } from 'wagmi/chains';

export const wagmiConfig = createConfig(
  getDefaultConfig({
    chains: [sepolia],
    // Reads go to public endpoints, so they do not depend on what the wallet is connected to.
    // Logs go through this app to the indexer, which the browser cannot reach itself.
    transports: { [sepolia.id]: sepoliaTransport(undefined, '/api/logs') },
    // Without a project id only browser wallets connect; WalletConnect stays unavailable.
    walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '',
    appName: 'Canopy',
    appDescription: 'Budgets for AI agents, enforced along their ENS names.',
    appUrl: 'https://app.canopypay.site',
    appIcon: 'https://app.canopypay.site/logo-512.png',
    ssr: true,
  }),
);
