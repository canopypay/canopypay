import {
  type Account,
  type Address,
  type Chain,
  type Hex,
  parseAbi,
  type PublicClient,
  type TransactionReceipt,
  type Transport,
  type WalletClient,
} from 'viem';

import { type Deployment, deployment } from './deployment.ts';
import { guardAbi } from './generated/guard-abi.ts';
import { dnsEncode, nodeOf } from './names.ts';

/** A name's spending allowance, as stored by the Guard. Amounts are in token base units. */
export interface Budget {
  limit: bigint;
  spent: bigint;
  /** Largest payment that goes through without the parent's approval. */
  autoLimit: bigint;
  /** Length of the budget period in seconds. */
  period: bigint;
  periodStart: bigint;
  exists: boolean;
}

/** A payment waiting for the parent name's controller. */
export interface Proposal {
  id: bigint;
  agentName: Hex;
  payeeName: Hex;
  amount: bigint;
}

/** The Guard of one organisation. Callers default to the demo organisation. */
function guardOf(target: Deployment): { address: Address; abi: typeof guardAbi } {
  return { address: target.guard, abi: guardAbi } as const;
}

export async function readBudget(
  client: PublicClient,
  name: string,
  target: Deployment = deployment,
): Promise<Budget> {
  return client.readContract({
    ...guardOf(target),
    functionName: 'budgetOf',
    args: [nodeOf(name)],
  });
}

/** What is left of a budget in its current period at `now` (seconds). */
export function remaining(budget: Budget, now: bigint): bigint {
  if (now >= budget.periodStart + budget.period) return budget.limit;
  return budget.limit > budget.spent ? budget.limit - budget.spent : 0n;
}

export async function readProposal(
  client: PublicClient,
  id: bigint,
  target: Deployment = deployment,
): Promise<Proposal | null> {
  const proposal = await client.readContract({
    ...guardOf(target),
    functionName: 'proposalOf',
    args: [id],
  });
  return proposal.amount === 0n ? null : { id, ...proposal };
}

/** A wallet that signs with its own account, such as an agent's key. */
export type SigningWallet = WalletClient<Transport, Chain, Account>;

/** Public endpoints balance across nodes; a second block keeps the next read from lagging. */
const CONFIRMATIONS = 2;

/** Waits for a transaction and throws when it reverted: a mined transaction is not a success. */
export async function confirm(client: PublicClient, hash: Hex): Promise<TransactionReceipt> {
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
  if (receipt.status === 'reverted') throw new Error(`Transaction ${hash} reverted`);
  return receipt;
}

/** Proposals still waiting for a decision, oldest first, found from the Guard's own events. */
export async function readPendingProposals(
  client: PublicClient,
  target: Deployment = deployment,
): Promise<Proposal[]> {
  const logs = await client.getContractEvents({
    ...guardOf(target),
    eventName: 'Proposed',
    fromBlock: target.guardDeployBlock,
  });
  const proposals = await Promise.all(
    logs.map(async (log) =>
      log.args.id === undefined ? null : readProposal(client, log.args.id, target),
    ),
  );
  return proposals.filter((proposal) => proposal !== null);
}

/**
Approves or rejects a proposal. The wallet must control the name above the proposing agent.
Simulates first, so a refusal throws before any gas is spent; see `refusalFromError`.
*/
export async function decideProposal(
  client: PublicClient,
  wallet: SigningWallet,
  id: bigint,
  decision: 'approve' | 'reject',
  target: Deployment = deployment,
): Promise<Hex> {
  const { request } = await client.simulateContract({
    ...guardOf(target),
    account: wallet.account,
    functionName: decision,
    args: [id],
  });
  return wallet.writeContract(request);
}

/**
Asks the Guard to pay `payeeName` from the budget of `agentName`.
Simulates first, so a refusal throws before any gas is spent; see `refusalFromError`.
*/
export async function pay(
  client: PublicClient,
  wallet: SigningWallet,
  args: { agentName: string; payeeName: string; amount: bigint },
  target: Deployment = deployment,
): Promise<Hex> {
  const { request } = await client.simulateContract({
    ...guardOf(target),
    account: wallet.account,
    functionName: 'pay',
    args: [dnsEncode(args.agentName), dnsEncode(args.payeeName), args.amount],
  });
  return wallet.writeContract(request);
}

/** Gives `childName` a budget carved from `parentName`. The caller must control the parent. */
export async function allocate(
  client: PublicClient,
  wallet: SigningWallet,
  args: {
    parentName: string;
    childName: string;
    limit: bigint;
    period: bigint;
    autoLimit: bigint;
  },
  target: Deployment = deployment,
): Promise<Hex> {
  const { request } = await client.simulateContract({
    ...guardOf(target),
    account: wallet.account,
    functionName: 'allocate',
    args: [
      dnsEncode(args.parentName),
      dnsEncode(args.childName),
      args.limit,
      args.period,
      args.autoLimit,
    ],
  });
  return wallet.writeContract(request);
}

/** Uniswap v3 QuoterV2 on Sepolia. */
const QUOTER: Address = '0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3';
const quoterAbi = parseAbi([
  'struct QuoteParams { address tokenIn; address tokenOut; uint256 amountIn; uint24 fee; uint160 sqrtPriceLimitX96; }',
  'function quoteExactInputSingle(QuoteParams params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);
const BPS = 10_000n;

/**
 * Pays `payeeName` in the token it prefers by swapping on Uniswap. The minimum amount out is
 * the current Uniswap quote less `slippageBps`; the swap reverts if the price moves further.
 */
export async function payWithSwap(
  client: PublicClient,
  wallet: SigningWallet,
  args: { agentName: string; payeeName: string; amountIn: bigint; slippageBps: bigint },
  target: Deployment = deployment,
): Promise<{ hash: Hex; tokenOut: Address; minOut: bigint }> {
  const preference = await client.readContract({
    ...guardOf(target),
    functionName: 'payeeTokenOf',
    args: [nodeOf(args.payeeName)],
  });
  const { result } = await client.simulateContract({
    address: QUOTER,
    abi: quoterAbi,
    functionName: 'quoteExactInputSingle',
    args: [
      {
        tokenIn: target.token,
        tokenOut: preference.token,
        amountIn: args.amountIn,
        fee: preference.poolFee,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
  const minOut = (result[0] * (BPS - args.slippageBps)) / BPS;

  const { request } = await client.simulateContract({
    ...guardOf(target),
    account: wallet.account,
    functionName: 'payWithSwap',
    args: [dnsEncode(args.agentName), dnsEncode(args.payeeName), args.amountIn, minOut],
  });
  return { hash: await wallet.writeContract(request), tokenOut: preference.token, minOut };
}
