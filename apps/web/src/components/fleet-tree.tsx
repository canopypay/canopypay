import type { FleetMember } from '@canopypay/sdk';
import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

import { CARD_TONES, type CardTone } from './name-card';

const TONE_BY_DEPTH: readonly CardTone[] = ['blue', 'pink', 'lilac'];
const ROLE_BY_DEPTH = ['Root', 'Agent', 'Sub agent'] as const;

type ChildrenOf = ReadonlyMap<string, FleetMember[]>;

/** One name: what it is, what it spent of what its parent gave it, and who holds it. */
async function Member({ member, depth }: Readonly<{ member: FleetMember; depth: number }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const level = Math.min(depth, TONE_BY_DEPTH.length - 1);
  const { tint } = CARD_TONES[TONE_BY_DEPTH[level] ?? 'blue'];
  const percent = limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit));

  return (
    <article
      className="w-60 rounded-2xl border bg-panel p-4 text-left backdrop-blur transition-transform hover:-translate-y-0.5"
      style={{ borderColor: `${tint}55`, boxShadow: `0 0 44px -14px ${tint}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="rounded-full px-2 py-0.5 text-xs font-medium"
          style={{ background: `${tint}22`, color: tint }}
        >
          {ROLE_BY_DEPTH[level]}
        </span>
        {agentId !== null && (
          <span className="flex items-center gap-1.5 text-xs text-soft">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
            <span title={`ERC-8004 agent ${agentId}`}>Verified</span>
          </span>
        )}
      </div>
      <h3 className="mt-3 truncate text-xl font-medium">{member.name.split('.', 1)[0]}</h3>
      <p className="truncate font-mono text-xs text-soft" title={member.name}>
        {member.name}
      </p>
      <p className="mt-4 text-2xl leading-none font-medium tabular-nums">
        {formatAmount(spent)}
        <span className="text-sm font-normal text-soft"> / {formatAmount(limit)} USDC</span>
      </p>
      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label={`${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`}
        aria-valuemin={0}
        aria-valuemax={Number(limit)}
        aria-valuenow={Number(spent)}
      >
        <div className="h-full rounded-full" style={{ background: tint, width: `${percent}%` }} />
      </div>
      <p className="mt-3 flex items-center justify-between gap-2 text-xs text-soft">
        <span>{member.parent === null ? 'Owner' : `Alone up to ${formatAmount(autoLimit)}`}</span>
        {member.address === null ? (
          <span className="font-medium text-red-400">cut off</span>
        ) : (
          <a
            href={`${EXPLORER_URL}/address/${member.address}`}
            className="font-mono underline underline-offset-2"
            aria-label={`${member.name} resolves to ${member.address}, view on the explorer`}
          >
            {shortAddress(member.address)}
          </a>
        )}
      </p>
    </article>
  );
}

/** A name with, on the row below it, the names it gave budgets to. Lines come from `.org-tree`. */
function Branch({
  member,
  depth,
  childrenOf,
}: Readonly<{ member: FleetMember; depth: number; childrenOf: ChildrenOf }>) {
  const children = childrenOf.get(member.name) ?? [];
  return (
    <li>
      <Member member={member} depth={depth} />
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <Branch key={child.node} member={child} depth={depth + 1} childrenOf={childrenOf} />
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
    <div className="tree-canvas overflow-x-auto rounded-3xl border border-line px-6 py-10">
      <ul className="org-tree">
        <Branch member={root} depth={0} childrenOf={childrenOf} />
      </ul>
    </div>
  );
}
