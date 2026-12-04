import 'server-only';

import { sepoliaTransport } from '@canopypay/sdk';
import { createPublicClient, type PublicClient } from 'viem';
import { sepolia } from 'viem/chains';

export const EXPLORER_URL = 'https://eth-sepolia.blockscout.com';

export const client: PublicClient = createPublicClient({
  chain: sepolia,
  transport: sepoliaTransport(process.env.SEPOLIA_RPC_URL),
});
