import type { FleetMember } from '@canopypay/sdk';
import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

import { AddAgent } from './add-agent';

type ChildrenOf = ReadonlyMap<string, FleetMember[]>;

/** One name: what it spent of what its parent gave it, and who holds it. */
async function Member({ member }: Readonly<{ member: FleetMember }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const percent = limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit));
  const label = member.name.split('.', 1)[0] ?? member.name;

  return (
    <article className="w-52 rounded-xl border border-line bg-panel p-3 text-left">
      <h3 className="flex items-center gap-1.5 font-mono text-sm" title={member.name}>
        <span className="truncate">
          {label}
          <span className="text-soft">{member.name.slice(label.length)}</span>
        </span>
        {agentId !== null && (
          <span className="text-emerald-400" title={`ERC-8004 agent ${agentId}`}>
            <span aria-hidden="true">&#10003;</span>
            <span className="sr-only">Verified agent</span>
          </span>
        )}
      </h3>
      <p className="mt-2.5 text-lg leading-none font-medium tabular-nums">
        {formatAmount(spent)}
        <span className="text-sm font-normal text-soft"> / {formatAmount(limit)} USDC</span>
      </p>
      <div
        className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label={`${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-ink" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2.5 flex items-center justify-between gap-2 text-xs text-soft">
        <span>{member.parent === null ? 'Owner' : `Alone up to ${formatAmount(autoLimit)}`}</span>
        {member.address === null ? (
          <span className="font-medium text-red-400">cut off</span>
        ) : (
          <a
            href={`${EXPLORER_URL}/address/${member.address}`}
            className="font-mono hover:text-ink"
            aria-label={`${member.name} resolves to ${member.address}, view on the explorer`}
          >
            {shortAddress(member.address)}
          </a>
        )}
      </p>
    </article>
  );
}

/** A name with, indented under it, the names it gave budgets to. Lines come from `.name-tree`. */
function Branch({
  member,
  guard,
  childrenOf,
}: Readonly<{ member: FleetMember; guard: Address; childrenOf: ChildrenOf }>) {
  const children = childrenOf.get(member.name) ?? [];
  return (
    <li>
      <div className="flex items-center gap-2">
        <Member member={member} />
        {/* ponytail: names made by the app get no subregistry, so only the root can add below itself. */}
        {member.parent === null && member.address !== null && (
          <AddAgent guard={guard} parentName={member.name} controller={member.address} />
        )}
      </div>
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <Branch key={child.node} member={child} guard={guard} childrenOf={childrenOf} />
          ))}
        </ul>
      )}
    </li>
  );
}

export async function FleetTree({ guard }: Readonly<{ guard: Address }>) {
  const fleet = await getFleet(guard);
  const childrenOf = new Map<string, FleetMember[]>();
  for (const member of fleet) {
    if (member.parent === null) continue;
    childrenOf.set(member.parent, [...(childrenOf.get(member.parent) ?? []), member]);
  }
  const root = fleet.find((member) => member.parent === null);
  if (root === undefined) return <p className="text-soft">No names yet.</p>;

  return (
    <div className="tree-canvas overflow-x-auto rounded-3xl border border-line px-6 py-8">
      <ul className="name-tree">
        <Branch member={root} guard={guard} childrenOf={childrenOf} />
      </ul>
    </div>
  );
}
