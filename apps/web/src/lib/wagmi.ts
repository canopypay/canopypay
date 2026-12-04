import { getDefaultConfig } from 'connectkit';
import { createConfig, http } from 'wagmi';
import { sepolia } from 'wagmi/chains';

/** Reads go to a public endpoint, so they do not depend on what the wallet is connected to. */
const RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';

export const wagmiConfig = createConfig(
  getDefaultConfig({
    chains: [sepolia],
    transports: { [sepolia.id]: http(RPC_URL, { retryCount: 6, retryDelay: 1500 }) },
    // Without a project id only browser wallets connect; WalletConnect stays unavailable.
    walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '',
    appName: 'Canopy',
    appDescription: 'Budgets for AI agents, enforced along their ENS names.',
    appUrl: 'https://app.canopypay.site',
    appIcon: 'https://app.canopypay.site/logo-512.png',
    ssr: true,
  }),
);
