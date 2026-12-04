import { deployment, type FleetMember } from '@canopypay/sdk';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

function depthOf(name: string): number {
  return name.split('.').length - deployment.rootName.split('.').length;
}

async function MemberRow({ member }: Readonly<{ member: FleetMember }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const label = `${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`;

  return (
    <li className="py-4" style={{ paddingLeft: `${depthOf(member.name) * 1.5}rem` }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-medium break-all">{member.name}</span>
          {agentId !== null && (
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-sky-900">
              ERC-8004 agent {agentId}, verified
            </span>
          )}
        </span>
        <span className="font-mono text-sm text-neutral-500">
          {member.address === null ? (
            <span className="text-red-700">does not resolve, branch cut off</span>
          ) : (
            <a
              href={`${EXPLORER_URL}/address/${member.address}`}
              className="underline-offset-2 hover:underline"
              aria-label={`${member.name} resolves to ${member.address}, view on the explorer`}
            >
              {shortAddress(member.address)}
            </a>
          )}
        </span>
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-neutral-200"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Number(limit)}
        aria-valuenow={Number(spent)}
      >
        <div
          className="h-full rounded-full bg-emerald-700"
          style={{ width: `${limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit))}%` }}
        />
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        {label}
        {member.parent !== null && `, automatic up to ${formatAmount(autoLimit)}`}
      </p>
    </li>
  );
}

export async function FleetTree() {
  const fleet = await getFleet();
  // Sorting by reversed labels puts every name directly under its parent.
  const ordered = fleet.toSorted((a, b) =>
    a.name
      .split('.')
      .toReversed()
      .join('.')
      .localeCompare(b.name.split('.').toReversed().join('.')),
  );

  return (
    <ul className="divide-y divide-neutral-200">
      {ordered.map((member) => (
        <MemberRow key={member.node} member={member} />
      ))}
    </ul>
  );
}
