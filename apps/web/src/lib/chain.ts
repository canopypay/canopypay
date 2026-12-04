import 'server-only';

import { createPublicClient, http, type PublicClient } from 'viem';
import { sepolia } from 'viem/chains';

const DEFAULT_RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';

export const EXPLORER_URL = 'https://eth-sepolia.blockscout.com';

export const client: PublicClient = createPublicClient({
  chain: sepolia,
  transport: http(process.env.SEPOLIA_RPC_URL ?? DEFAULT_RPC_URL),
});
