import 'server-only';

import { decodeRefusal, type Deployment, dnsDecode, guardAbi } from '@canopypay/sdk';
import { decodeFunctionData, type Hex, isHex } from 'viem';

import { client, EXPLORER_URL } from './chain';

/** One attempt by an agent to pay a name, and what the Guard did with it. */
export interface PayAttempt {
  hash: Hex;
  block: number;
  agentName: string;
  payeeName: string;
  amount: bigint;
  /** Paid in the payee's preferred token through Uniswap. */
  isSwap: boolean;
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
async function fetchGuardTransactions(target: Deployment): Promise<ExplorerTransaction[]> {
  const response = await fetch(
    `${EXPLORER_URL}/api/v2/addresses/${target.guard}/transactions?filter=to`,
  );
  if (!response.ok) throw new Error(`Explorer responded with ${response.status}`);

  const body = (await response.json()) as { items?: unknown };
  const rows = Array.isArray(body.items) ? body.items : [];
  const transactions = rows.map((row) => parseTransaction(row)).filter((tx) => tx !== null);
  return Promise.all(transactions.map((tx) => withRevertData(tx)));
}

/** The list leaves out why a transaction failed; the detail of that transaction has it. */
async function withRevertData(tx: ExplorerTransaction): Promise<ExplorerTransaction> {
  if (tx.ok || tx.revertData !== null) return tx;

  const response = await fetch(`${EXPLORER_URL}/api/v2/transactions/${tx.hash}`);
  return response.ok ? (parseTransaction(await response.json()) ?? tx) : tx;
}

function toAttempt(tx: ExplorerTransaction, paidHashes: Set<Hex>): PayAttempt | null {
  let call;
  try {
    call = decodeFunctionData({ abi: guardAbi, data: tx.input });
  } catch {
    return null;
  }
  if (call.functionName !== 'pay' && call.functionName !== 'payWithSwap') return null;

  const [agentName, payeeName, amount] = call.args;
  const refusal = tx.ok || tx.revertData === null ? null : decodeRefusal(tx.revertData);
  let outcome: PayAttempt['outcome'] = 'refused';
  if (tx.ok) outcome = paidHashes.has(tx.hash) ? 'paid' : 'awaiting approval';

  // Anyone can send the Guard malformed name bytes; such a call is skipped, not shown.
  let names;
  try {
    names = { agentName: dnsDecode(agentName), payeeName: dnsDecode(payeeName) };
  } catch {
    return null;
  }

  return {
    hash: tx.hash,
    block: tx.block,
    ...names,
    amount,
    isSwap: call.functionName === 'payWithSwap',
    outcome,
    reason: tx.ok ? null : (refusal?.reason ?? 'The transaction reverted.'),
  };
}

/** Every payment attempt against the Guard, newest first. */
export async function readPayAttempts(target: Deployment): Promise<PayAttempt[]> {
  const events = {
    address: target.guard,
    abi: guardAbi,
    fromBlock: target.guardDeployBlock,
  };
  const [transactions, paidLogs, swapLogs] = await Promise.all([
    fetchGuardTransactions(target),
    client.getContractEvents({ ...events, eventName: 'Paid' }),
    client.getContractEvents({ ...events, eventName: 'PaidWithSwap' }),
  ]);
  const paidHashes = new Set([...paidLogs, ...swapLogs].map((log) => log.transactionHash));

  return transactions
    .map((tx) => toAttempt(tx, paidHashes))
    .filter((attempt) => attempt !== null)
    .toSorted((a, b) => b.block - a.block);
}
