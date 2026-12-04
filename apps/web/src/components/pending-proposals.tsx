import { dnsDecode, parentName } from '@canopypay/sdk';

import { formatAmount } from '@/lib/format';
import { getPendingProposals } from '@/lib/queries';

/** Payments above an agent's automatic limit, held until the name above it decides. */
export async function PendingProposals() {
  const proposals = await getPendingProposals();
  if (proposals.length === 0) {
    return <p className="py-4 text-neutral-500">Nothing is waiting for approval.</p>;
  }

  return (
    <ul className="mt-3 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
      {proposals.map((proposal) => {
        const agent = dnsDecode(proposal.agentName);
        return (
          <li key={proposal.id.toString()} className="px-4 py-3">
            <p>
              <span className="font-medium">{agent}</span> wants to pay{' '}
              <span className="font-medium">{dnsDecode(proposal.payeeName)}</span>{' '}
              <span className="tabular-nums">{formatAmount(proposal.amount)} USDC</span>
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              Proposal {proposal.id.toString()}. Only {parentName(agent)} can approve or reject it.
            </p>
          </li>
        );
      })}
    </ul>
  );
}
