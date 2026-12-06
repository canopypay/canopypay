import 'server-only';

import { decodeRefusal, type Deployment, dnsDecode, guardAbi, nodeOf } from '@canopypay/sdk';
import {
  decodeFunctionData,
  type Hex,
  isHex,
  parseEventLogs,
  type ParseEventLogsReturnType,
} from 'viem';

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

/** What the Guard's own events say about payments, read once for the whole list. */
interface Ledger {
  /** Transactions that paid at once. */
  paid: Map<
    Hex,
    { agentNode: Hex; payeeNode: Hex; amount: bigint; block: number; isSwap: boolean }
  >;
  /** Proposals by the transaction that made them. */
  proposed: Map<Hex, { id: bigint; agentNode: Hex; payeeNode: Hex; amount: bigint; block: number }>;
  /** How each decided proposal ended. */
  decided: Map<bigint, 'paid' | 'refused'>;
  /** The names behind the nodes that events carry. */
  names: Map<Hex, string>;
}

function nameOf(encoded: Hex | undefined): string | null {
  try {
    return encoded === undefined ? null : dnsDecode(encoded);
  } catch {
    return null;
  }
}

type GuardLog = ParseEventLogsReturnType<typeof guardAbi, undefined, true>[number];

/** Writes what one event says into the ledger; `approvals` collects approving transactions. */
function record(ledger: Ledger, approvals: Set<Hex>, log: GuardLog): void {
  const block = Number(log.blockNumber);
  switch (log.eventName) {
    case 'Paid': {
      const { agentNode, payeeNode, amount } = log.args;
      ledger.paid.set(log.transactionHash, { agentNode, payeeNode, amount, block, isSwap: false });
      return;
    }
    case 'PaidWithSwap': {
      const { agentNode, payeeNode, amountIn } = log.args;
      const row = { agentNode, payeeNode, amount: amountIn, block, isSwap: true };
      ledger.paid.set(log.transactionHash, row);
      return;
    }
    case 'Proposed': {
      const { id, agentNode, payeeNode, amount } = log.args;
      ledger.proposed.set(log.transactionHash, { id, agentNode, payeeNode, amount, block });
      return;
    }
    case 'Approved': {
      ledger.decided.set(log.args.id, 'paid');
      approvals.add(log.transactionHash);
      return;
    }
    case 'Rejected': {
      ledger.decided.set(log.args.id, 'refused');
      return;
    }
    case 'Allocated': {
      const name = nameOf(log.args.childName);
      if (name !== null) ledger.names.set(log.args.childNode, name);
      return;
    }
    case 'PayeeAllowed': {
      const name = nameOf(log.args.payeeName);
      if (name !== null) ledger.names.set(log.args.payeeNode, name);
      return;
    }
    default:
  }
}

async function readLedger(target: Deployment): Promise<Ledger> {
  const ledger: Ledger = {
    paid: new Map(),
    proposed: new Map(),
    decided: new Map(),
    names: new Map([[nodeOf(target.rootName), target.rootName]]),
  };
  const approvals = new Set<Hex>();
  const raw = await client.getLogs({ address: target.guard, fromBlock: target.guardDeployBlock });
  // Strict: a log that does not fit the ABI is left out instead of arriving half decoded.
  const logs = parseEventLogs({ abi: guardAbi, logs: raw, strict: true });
  for (const log of logs) record(ledger, approvals, log);
  // An approval pays inside its own transaction; that payment belongs to the proposal's row.
  for (const hash of approvals) ledger.paid.delete(hash);
  return ledger;
}

const REJECTED = 'The name above rejected it.';

/** How a proposal stands now: waiting, paid after approval, or rejected. */
function proposalOutcome(ledger: Ledger, id: bigint): Pick<PayAttempt, 'outcome' | 'reason'> {
  const outcome = ledger.decided.get(id) ?? 'awaiting approval';
  return { outcome, reason: outcome === 'refused' ? REJECTED : null };
}

function toAttempt(tx: ExplorerTransaction, ledger: Ledger): PayAttempt | null {
  let call;
  try {
    call = decodeFunctionData({ abi: guardAbi, data: tx.input });
  } catch {
    return null;
  }
  if (call.functionName !== 'pay' && call.functionName !== 'payWithSwap') return null;

  const [agentName, payeeName, amount] = call.args;
  // Anyone can send the Guard malformed name bytes; such a call is skipped, not shown.
  const agent = nameOf(agentName);
  const payee = nameOf(payeeName);
  if (agent === null || payee === null) return null;

  const row = {
    hash: tx.hash,
    block: tx.block,
    agentName: agent,
    payeeName: payee,
    amount,
    isSwap: call.functionName === 'payWithSwap',
  };
  if (!tx.ok) {
    const refusal = tx.revertData === null ? null : decodeRefusal(tx.revertData);
    return { ...row, outcome: 'refused', reason: refusal?.reason ?? 'The transaction reverted.' };
  }
  const proposal = ledger.proposed.get(tx.hash);
  return proposal === undefined
    ? { ...row, outcome: 'paid', reason: null }
    : { ...row, ...proposalOutcome(ledger, proposal.id) };
}

/** The list without the explorer: everything the events hold, which leaves out refusals. */
function fromLedger(ledger: Ledger): PayAttempt[] {
  const nameFor = (node: Hex): string => ledger.names.get(node) ?? `${node.slice(0, 10)}…`;
  const paid = [...ledger.paid].map(([hash, row]) => ({
    hash,
    block: row.block,
    agentName: nameFor(row.agentNode),
    payeeName: nameFor(row.payeeNode),
    amount: row.amount,
    isSwap: row.isSwap,
    outcome: 'paid' as const,
    reason: null,
  }));
  const proposed = [...ledger.proposed].map(([hash, row]) => ({
    hash,
    block: row.block,
    agentName: nameFor(row.agentNode),
    payeeName: nameFor(row.payeeNode),
    amount: row.amount,
    isSwap: false,
    ...proposalOutcome(ledger, row.id),
  }));
  return [...paid, ...proposed];
}

/**
 * Every payment attempt against the Guard, newest first. Refused attempts emit no events and
 * come from the explorer; when it does not answer, the list still shows what the events hold.
 */
export async function readPayAttempts(target: Deployment): Promise<PayAttempt[]> {
  const ledger = await readLedger(target);
  let attempts: PayAttempt[];
  try {
    const transactions = await fetchGuardTransactions(target);
    attempts = transactions.map((tx) => toAttempt(tx, ledger)).filter((row) => row !== null);
  } catch {
    attempts = fromLedger(ledger);
  }
  return attempts.toSorted((a, b) => b.block - a.block);
}
