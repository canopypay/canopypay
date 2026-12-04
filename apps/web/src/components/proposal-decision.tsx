'use client';

import { decideProposal, loadDeployment } from '@canopypay/sdk';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Address } from 'viem';

import { connectWallet, explain } from '@/lib/wallet';

type Decision = 'approve' | 'reject';

/** Sends the decision from the visitor's own wallet. The Guard refuses any other controller. */
async function decide(guard: Address, id: bigint, decision: Decision): Promise<string> {
  try {
    const { client, wallet } = await connectWallet();
    const target = await loadDeployment(client, guard);
    if (target === null) return 'This is not a Canopy Guard.';

    const hash = await decideProposal(client, wallet, id, decision, target);
    await client.waitForTransactionReceipt({ hash, confirmations: 2 });
    return decision === 'approve' ? 'Approved and paid.' : 'Rejected.';
  } catch (error) {
    return explain(error);
  }
}

export function ProposalDecision({ id, guard }: Readonly<{ id: string; guard: Address }>) {
  const router = useRouter();
  const [pending, setPending] = useState<Decision | null>(null);
  const [message, setMessage] = useState('');

  async function onDecide(decision: Decision) {
    setPending(decision);
    setMessage('Confirm in your wallet, then wait for two confirmations.');
    setMessage(await decide(guard, BigInt(id), decision));
    setPending(null);
    router.refresh();
  }

  return (
    <div className="mt-auto pt-6">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => void onDecide('approve')}
          className="rounded-sm bg-[#16202a] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => void onDecide('reject')}
          className="rounded-sm border border-[#16202a]/40 px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {pending === 'reject' ? 'Rejecting…' : 'Reject'}
        </button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm">
        {message}
      </p>
    </div>
  );
}
