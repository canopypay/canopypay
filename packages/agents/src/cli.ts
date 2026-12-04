import { createPublicClient, createWalletClient, http, isAddress, isHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';

import { runAgent } from './agent.ts';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined || value === '') throw new Error(`Missing environment variable ${key}`);
  return value;
}

const task = process.argv.slice(2).join(' ');
if (task === '') throw new Error('Usage: pnpm agent "<task in plain language>"');

const privateKey = requireEnv('AGENT_PRIVATE_KEY');
if (!isHex(privateKey)) throw new Error('AGENT_PRIVATE_KEY must be a 0x-prefixed hex key');

const child = process.env.CHILD_AGENT_ADDRESS ?? '';
const transport = http(process.env.SEPOLIA_RPC_URL);
const { report, steps } = await runAgent(
  {
    name: requireEnv('AGENT_NAME'),
    ...(isAddress(child) && { childAddress: child }),
    client: createPublicClient({ chain: sepolia, transport }),
    wallet: createWalletClient({
      account: privateKeyToAccount(privateKey),
      chain: sepolia,
      transport,
    }),
  },
  task,
);
for (const step of steps) console.info(`${step.tool}: ${step.result}`);
console.info(report);
