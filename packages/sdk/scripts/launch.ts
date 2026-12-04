import { setTimeout as sleep } from 'node:timers/promises';

import { createPublicClient, createWalletClient, type Hex, http, keccak256, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';

import {
  isLabelAvailable,
  launchOrganisation,
  readCommitmentAge,
  reserveName,
} from '../src/index.ts';

/**
 * Starts an organisation from the command line: `pnpm launch <label>`.
 * Registers `<label>.eth` to FOUNDER_PRIVATE_KEY and creates a Guard that key owns, with a
 * weekly limit and a treasury of 1,000 test USDC.
 */
const label = process.argv[2];
const key = process.env.FOUNDER_PRIVATE_KEY;
if (label === undefined || key === undefined) {
  throw new Error('Usage: FOUNDER_PRIVATE_KEY=0x... pnpm launch <label>');
}

const transport = http(process.env.SEPOLIA_RPC_URL, { retryCount: 6, retryDelay: 1500 });
const client = createPublicClient({ chain: sepolia, transport });
if (!(await isLabelAvailable(client, label))) throw new Error(`${label}.eth is taken`);

const wallet = createWalletClient({
  account: privateKeyToAccount(key as Hex),
  chain: sepolia,
  transport,
});
const secret = keccak256(toHex(`${label}:${Date.now()}`));
console.info('reserved', await reserveName(client, wallet, label, secret));

const age = await readCommitmentAge(client);
console.info(`waiting ${age} seconds for the commitment to mature`);
await sleep((Number(age) + 15) * 1000);

const WEEK = 7n * 86_400n;
const THOUSAND_USDC = 1_000_000_000n;
const { hash, guard } = await launchOrganisation(client, wallet, {
  label,
  secret,
  terms: {
    rootLimit: THOUSAND_USDC,
    rootPeriod: WEEK,
    payeeCooldown: 2n * 86_400n,
    treasury: THOUSAND_USDC,
  },
});
console.info('launched', hash);
console.info(`${label}.eth is guarded by ${guard}`);
