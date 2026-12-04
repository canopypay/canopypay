import { dnsDecode, parentName } from '@canopypay/sdk';
import type { Address } from 'viem';

import { formatAmount } from '@/lib/format';
import { getPendingProposals } from '@/lib/queries';

import { NameCard } from './name-card';
import { ProposalDecision } from './proposal-decision';

/** Payments above an agent's automatic limit, held until the name above it decides. */
export async function PendingProposals({ guard }: Readonly<{ guard: Address }>) {
  const proposals = await getPendingProposals(guard);
  if (proposals.length === 0) {
    return <p className="text-soft">Nothing is waiting for approval.</p>;
  }

  return (
    <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {proposals.map((proposal) => {
        const agent = dnsDecode(proposal.agentName);
        return (
          <li key={proposal.id.toString()}>
            <NameCard
              tone="cream"
              kicker={`Proposal ${proposal.id.toString()}`}
              title={`${formatAmount(proposal.amount)} USDC`}
              bubble={`${agent} to ${dnsDecode(proposal.payeeName)}`}
            >
              <p className="mt-4 text-sm">{parentName(agent)} decides.</p>
              <ProposalDecision id={proposal.id.toString()} guard={guard} />
            </NameCard>
          </li>
        );
      })}
    </ul>
  );
}
