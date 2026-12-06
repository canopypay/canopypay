import 'server-only';

import { sepoliaTransport } from '@canopypay/sdk';
import { createPublicClient, type PublicClient } from 'viem';
import { sepolia } from 'viem/chains';

export const EXPLORER_URL = 'https://eth-sepolia.blockscout.com';

/** The indexer's log endpoint; unset means logs come from the node. */
export const INDEXER_LOGS_URL =
  process.env.INDEXER_URL === undefined ? undefined : `${process.env.INDEXER_URL}/logs`;

export const client: PublicClient = createPublicClient({
  chain: sepolia,
  transport: sepoliaTransport(process.env.SEPOLIA_RPC_URL, INDEXER_LOGS_URL),
});
