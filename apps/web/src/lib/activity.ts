import 'server-only';

import { decodeRefusal, deployment, dnsDecode, guardAbi } from '@canopypay/sdk';
import { decodeFunctionData, type Hex, isHex } from 'viem';

import { client, EXPLORER_URL } from './chain';

/** One attempt by an agent to pay a name, and what the Guard did with it. */
export interface PayAttempt {
  hash: Hex;
  block: number;
  agentName: string;
  payeeName: string;
  amount: bigint;
  outcome: 'paid' | 'awaiting approval' | 'refused';
  /** Why the Guard refused; null unless the outcome is `refused`. */
  reason: string | null;
}

interface ExplorerTransaction {
  hash: Hex;
  block: number;
  ok: boolean;
  input: Hex;
  revertData: Hex | null;
}

/** Keeps only the fields we use from an explorer row, and only when they have the expected shape. */
function parseTransaction(row: unknown): ExplorerTransaction | null {
  if (typeof row !== 'object' || row === null) return null;
  const { hash, block_number, status, raw_input, revert_reason } = row as Record<string, unknown>;
  if (typeof block_number !== 'number' || !isHex(hash) || !isHex(raw_input)) return null;

  const raw =
    typeof revert_reason === 'object' && revert_reason !== null
      ? (revert_reason as Record<string, unknown>).raw
      : null;
  return {
    hash,
    block: block_number,
    ok: status === 'ok',
    input: raw_input,
    revertData: isHex(raw) ? raw : null,
  };
}

/**
 * Failed transactions emit no events, so refusals are read from the explorer's list of
 * transactions sent to the Guard.
 * ponytail: first explorer page only (50 rows), follow next_page_params if history grows.
 */
async function fetchGuardTransactions(): Promise<ExplorerTransaction[]> {
  const response = await fetch(
    `${EXPLORER_URL}/api/v2/addresses/${deployment.guard}/transactions?filter=to`,
  );
  if (!response.ok) throw new Error(`Explorer responded with ${response.status}`);

  const body = (await response.json()) as { items?: unknown };
  const rows = Array.isArray(body.items) ? body.items : [];
  return rows.map((row) => parseTransaction(row)).filter((tx) => tx !== null);
}

function toAttempt(tx: ExplorerTransaction, paidHashes: Set<Hex>): PayAttempt | null {
  let call;
  try {
    call = decodeFunctionData({ abi: guardAbi, data: tx.input });
  } catch {
    return null;
  }
  if (call.functionName !== 'pay') return null;

  const [agentName, payeeName, amount] = call.args;
  const refusal = tx.ok || tx.revertData === null ? null : decodeRefusal(tx.revertData);
  let outcome: PayAttempt['outcome'] = 'refused';
  if (tx.ok) outcome = paidHashes.has(tx.hash) ? 'paid' : 'awaiting approval';

  return {
    hash: tx.hash,
    block: tx.block,
    agentName: dnsDecode(agentName),
    payeeName: dnsDecode(payeeName),
    amount,
    outcome,
    reason: tx.ok ? null : (refusal?.reason ?? 'The transaction reverted.'),
  };
}

/** Every payment attempt against the Guard, newest first. */
export async function readPayAttempts(): Promise<PayAttempt[]> {
  const [transactions, paidLogs] = await Promise.all([
    fetchGuardTransactions(),
    client.getContractEvents({
      address: deployment.guard,
      abi: guardAbi,
      eventName: 'Paid',
      fromBlock: deployment.guardDeployBlock,
    }),
  ]);
  const paidHashes = new Set(paidLogs.map((log) => log.transactionHash));

  return transactions
    .map((tx) => toAttempt(tx, paidHashes))
    .filter((attempt) => attempt !== null)
    .toSorted((a, b) => b.block - a.block);
}
