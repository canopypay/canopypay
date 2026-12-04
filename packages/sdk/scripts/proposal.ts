import { createPublicClient, createWalletClient, formatUnits, http, isHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia } from 'viem/chains';

import { TOKEN_DECIMALS } from '../src/deployment.ts';
import { refusalFromError } from '../src/errors.ts';
import { decideProposal, readPendingProposals } from '../src/guard.ts';
import { dnsDecode } from '../src/names.ts';

/**
 * Lists pending proposals, or decides one with the key of the name above the proposing agent.
 * Usage: pnpm proposal [approve|reject <id>]
 * Environment: APPROVER_PRIVATE_KEY (to decide), SEPOLIA_RPC_URL.
 */
const transport = http(process.env.SEPOLIA_RPC_URL, { retryCount: 6, retryDelay: 1500 });
const client = createPublicClient({ chain: sepolia, transport });
const [decision, id] = process.argv.slice(2);

if (decision === undefined) {
  const pending = await readPendingProposals(client);
  for (const proposal of pending) {
    const amount = formatUnits(proposal.amount, TOKEN_DECIMALS);
    console.info(
      `#${proposal.id}  ${dnsDecode(proposal.agentName)} -> ${dnsDecode(proposal.payeeName)}  ${amount} USDC`,
    );
  }
} else {
  if (id === undefined || (decision !== 'approve' && decision !== 'reject')) {
    throw new Error('Usage: pnpm proposal [approve|reject <id>]');
  }
  const key = process.env.APPROVER_PRIVATE_KEY;
  if (!isHex(key)) throw new Error('APPROVER_PRIVATE_KEY must be a 0x-prefixed hex key');
  const wallet = createWalletClient({
    account: privateKeyToAccount(key),
    chain: sepolia,
    transport,
  });

  try {
    const hash = await decideProposal(client, wallet, BigInt(id), decision);
    await client.waitForTransactionReceipt({ hash, confirmations: 2 });
    console.info(`Proposal ${id}: ${decision} in ${hash}`);
  } catch (error) {
    const refusal = refusalFromError(error);
    if (refusal === null) throw error;
    console.error(`Refused by the Guard (${refusal.name}): ${refusal.reason}`);
    process.exitCode = 1;
  }
}
