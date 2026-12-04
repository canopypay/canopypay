import type { FleetMember } from '@canopypay/sdk';
import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

import { CARD_TONES, type CardTone } from './name-card';

const TONE_BY_DEPTH: readonly CardTone[] = ['blue', 'pink', 'lilac'];
const ROLE_BY_DEPTH = ['Root', 'Agent', 'Agent of an agent'] as const;

type ChildrenOf = ReadonlyMap<string, FleetMember[]>;

/** One name: what it is, what it spent of what its parent gave it, and who holds it. */
async function Member({ member, depth }: Readonly<{ member: FleetMember; depth: number }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const level = Math.min(depth, TONE_BY_DEPTH.length - 1);
  const { tint } = CARD_TONES[TONE_BY_DEPTH[level] ?? 'blue'];
  const percent = limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit));

  return (
    <article className="grid gap-x-8 gap-y-3 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-[1fr_14rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className="rounded-lg px-2 py-0.5 font-mono text-sm [overflow-wrap:anywhere]"
            style={{ background: `${tint}26`, color: tint }}
          >
            {member.name}
          </h3>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-soft">
            {ROLE_BY_DEPTH[level]}
          </span>
        </div>
        <p className="mt-3 text-sm text-soft">
          {member.parent !== null && <>Pays up to {formatAmount(autoLimit)} USDC alone · </>}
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
          {agentId !== null && (
            <>
              {' · '}
              <span className="inline-flex items-center gap-1.5">
                ERC-8004 agent {agentId}
                <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                <span className="sr-only">verified</span>
              </span>
            </>
          )}
        </p>
      </div>
      <div>
        <p className="text-2xl leading-none font-medium tabular-nums">
          {formatAmount(spent)}
          <span className="text-sm font-normal text-soft"> / {formatAmount(limit)} USDC</span>
        </p>
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-label={`${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`}
          aria-valuemin={0}
          aria-valuemax={Number(limit)}
          aria-valuenow={Number(spent)}
        >
          <div className="h-full rounded-full" style={{ background: tint, width: `${percent}%` }} />
        </div>
      </div>
    </article>
  );
}

/** A name and, indented under a connecting line, the names it gave budgets to. */
function Branch({
  member,
  depth,
  childrenOf,
}: Readonly<{ member: FleetMember; depth: number; childrenOf: ChildrenOf }>) {
  const children = childrenOf.get(member.name) ?? [];
  return (
    <>
      <Member member={member} depth={depth} />
      {children.length > 0 && (
        <ul className="ml-5 sm:ml-8">
          {children.map((child) => (
            <li
              key={child.node}
              className="relative pt-3 pl-5 before:absolute before:top-11 before:left-0 before:h-px before:w-5 before:bg-line after:absolute after:top-0 after:left-0 after:h-full after:w-px after:bg-line last:after:h-11 sm:pl-8 sm:before:w-8"
            >
              <Branch member={child} depth={depth + 1} childrenOf={childrenOf} />
            </li>
          ))}
        </ul>
      )}
    </>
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
    <div>
      <Branch member={root} depth={0} childrenOf={childrenOf} />
    </div>
  );
}
