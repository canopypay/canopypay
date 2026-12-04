'use client';

import { decideProposal, refusalFromError } from '@canopypay/sdk';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createPublicClient, createWalletClient, custom, type EIP1193Provider } from 'viem';
import { sepolia } from 'viem/chains';

type Decision = 'approve' | 'reject';

function injectedProvider(): EIP1193Provider | null {
  return (globalThis as { ethereum?: EIP1193Provider }).ethereum ?? null;
}

/** Sends the decision from the visitor's own wallet. The Guard refuses any other controller. */
async function decide(id: bigint, decision: Decision): Promise<string> {
  const provider = injectedProvider();
  if (provider === null) return 'No browser wallet was found.';

  const transport = custom(provider);
  const connecting = createWalletClient({ chain: sepolia, transport });
  try {
    const [account] = await connecting.requestAddresses();
    if (account === undefined) return 'The wallet returned no account.';
    await connecting.switchChain({ id: sepolia.id });

    const client = createPublicClient({ chain: sepolia, transport });
    const wallet = createWalletClient({ account, chain: sepolia, transport });
    const hash = await decideProposal(client, wallet, id, decision);
    await client.waitForTransactionReceipt({ hash, confirmations: 2 });
    return decision === 'approve' ? 'Approved and paid.' : 'Rejected.';
  } catch (error) {
    const refusal = refusalFromError(error);
    return refusal === null
      ? 'The wallet did not send the transaction.'
      : `Refused: ${refusal.name}. ${refusal.reason}`;
  }
}

export function ProposalDecision({ id }: Readonly<{ id: string }>) {
  const router = useRouter();
  const [pending, setPending] = useState<Decision | null>(null);
  const [message, setMessage] = useState('');

  async function onDecide(decision: Decision) {
    setPending(decision);
    setMessage('Confirm in your wallet, then wait for two confirmations.');
    setMessage(await decide(BigInt(id), decision));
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
          className="rounded-md bg-[#16202a] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => void onDecide('reject')}
          className="rounded-md border border-[#16202a]/40 px-4 py-2 text-sm font-medium disabled:opacity-50"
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
