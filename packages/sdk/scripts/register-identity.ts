import { createPublicClient, createWalletClient, type Hex, http, isHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';

import type { SigningWallet } from '../src/guard.ts';
import { linkIdentity, registerIdentity, verifyIdentity } from '../src/identity.ts';

/**
 * Registers an agent in the ERC-8004 registry with its own key, then links it from its ENS name.
 * Environment: AGENT_NAME, AGENT_PRIVATE_KEY, RESOLVER_ADMIN_PRIVATE_KEY, SEPOLIA_RPC_URL.
 */
function requireKey(variable: string): Hex {
  const value = process.env[variable];
  if (!isHex(value)) throw new Error(`${variable} must be a 0x-prefixed hex key`);
  return value;
}

const name = process.env.AGENT_NAME;
if (name === undefined || name === '') throw new Error('AGENT_NAME is required');

const transport = http(process.env.SEPOLIA_RPC_URL, { retryCount: 6, retryDelay: 1500 });
const client = createPublicClient({ chain: sepolia, transport });
function walletFor(variable: string): SigningWallet {
  return createWalletClient({
    account: privateKeyToAccount(requireKey(variable)),
    chain: sepolia,
    transport,
  });
}

const agentId = await registerIdentity(client, walletFor('AGENT_PRIVATE_KEY'), name);
console.info(`${name} registered as agent ${agentId}`);

const hash = await linkIdentity(client, walletFor('RESOLVER_ADMIN_PRIVATE_KEY'), name, agentId);
console.info(`linked from ENS in ${hash}`);
console.info(await verifyIdentity(client, name, agentId));
