import { dnsDecode, parentName } from '@canopypay/sdk';
import type { Address } from 'viem';

import { formatAmount } from '@/lib/format';
import { getPendingProposals } from '@/lib/queries';

import { ProposalDecision } from './proposal-decision';

/** Payments above an agent's automatic limit, held until the name above it decides. */
export async function PendingProposals({ guard }: Readonly<{ guard: Address }>) {
  const proposals = await getPendingProposals(guard);
  if (proposals.length === 0) return null;

  return (
    <section aria-labelledby="waiting-heading" className="mb-10">
      <h2 id="waiting-heading" className="text-lg font-medium">
        Waiting for approval
      </h2>
      <ul className="mt-3 grid gap-3">
        {proposals.map((proposal) => {
          const agent = dnsDecode(proposal.agentName);
          return (
            <li
              key={proposal.id.toString()}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-panel p-4"
            >
              <div className="min-w-0">
                <p className="text-xl leading-none font-medium tabular-nums">
                  {formatAmount(proposal.amount)}
                  <span className="text-sm font-normal text-soft"> USDC</span>
                </p>
                <p className="mt-2 font-mono text-sm [overflow-wrap:anywhere]">
                  {agent} <span className="text-soft">to</span> {dnsDecode(proposal.payeeName)}
                </p>
                <p className="mt-1 text-xs text-soft">{parentName(agent)} decides</p>
              </div>
              <ProposalDecision id={proposal.id.toString()} guard={guard} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
