import { dnsDecode, parentName } from '@canopypay/sdk';

import { formatAmount } from '@/lib/format';
import { getPendingProposals } from '@/lib/queries';

import { ProposalDecision } from './proposal-decision';

/** Payments above an agent's automatic limit, held until the name above it decides. */
export async function PendingProposals() {
  const proposals = await getPendingProposals();
  if (proposals.length === 0) {
    return <p className="py-4 text-soft">Nothing is waiting for approval.</p>;
  }

  return (
    <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
      {proposals.map((proposal) => {
        const agent = dnsDecode(proposal.agentName);
        return (
          <li key={proposal.id.toString()} className="px-4 py-3">
            <p>
              <span className="font-medium">{agent}</span> wants to pay{' '}
              <span className="font-medium">{dnsDecode(proposal.payeeName)}</span>{' '}
              <span className="tabular-nums">{formatAmount(proposal.amount)} USDC</span>
            </p>
            <p className="mt-1 text-sm text-soft">
              Proposal {proposal.id.toString()}. Only {parentName(agent)} can approve or reject it.
            </p>
            <ProposalDecision id={proposal.id.toString()} />
          </li>
        );
      })}
    </ul>
  );
}
