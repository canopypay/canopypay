import type { FleetMember } from '@canopypay/sdk';
import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getProfile, getVerifiedAgentId } from '@/lib/queries';

import { ActionDialog } from './action-dialog';

type ChildrenOf = ReadonlyMap<string, FleetMember[]>;

/** One name: what it spent of what its parent gave it, and who holds it. */
async function Member({ member }: Readonly<{ member: FleetMember }>) {
  const [agentId, profile] = await Promise.all([
    getVerifiedAgentId(member.name),
    getProfile(member.name),
  ]);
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
      {profile.scope !== null && <p className="mt-1 text-xs text-soft">Buys {profile.scope}</p>}
      {profile.strategy !== null && (
        <p className="mt-1 truncate text-xs text-soft" title={profile.strategy.text}>
          Follows {profile.strategy.author}
        </p>
      )}
      {profile.skills !== null && profile.skills.length > 0 && (
        <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Skills">
          {profile.skills.map((skill) => (
            <li key={skill} className="rounded border border-line px-1.5 text-xs text-soft">
              {skill}
            </li>
          ))}
        </ul>
      )}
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

/** What every card on the board needs to offer its actions. */
interface BoardContext {
  guard: Address;
  childrenOf: ChildrenOf;
  payees: readonly string[];
  /** True while the organisation has no agent yet. */
  isEmpty: boolean;
}

/** A name with, indented under it, the names it gave budgets to. Lines come from `.name-tree`. */
function Branch({ member, board }: Readonly<{ member: FleetMember; board: BoardContext }>) {
  const children = board.childrenOf.get(member.name) ?? [];
  const { address } = member;
  const form = { guard: board.guard, agents: [], payees: [] };
  return (
    <li>
      <div className="flex items-center gap-2">
        <Member member={member} />
        {/* ponytail: names made by the app get no subregistry, so only the root can add below itself. */}
        {member.parent === null && address !== null && (
          <ActionDialog
            {...form}
            action="agent"
            label={`Add an agent under ${member.name}`}
            rootName={member.name}
            owner={address}
            isNext={board.isEmpty}
          >
            <span aria-hidden="true">+</span>
          </ActionDialog>
        )}
        {member.parent !== null && address !== null && (
          <ActionDialog
            {...form}
            action="pay"
            label={`Pay from ${member.name}`}
            owner={address}
            agents={[{ name: member.name, address }]}
            payees={board.payees}
          >
            Pay
          </ActionDialog>
        )}
      </div>
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <Branch key={child.node} member={child} board={board} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Who can spend: the root name and every name below it, each with its budget. */
export function FleetTree({
  guard,
  fleet,
  payees,
}: Readonly<{ guard: Address; fleet: readonly FleetMember[]; payees: readonly string[] }>) {
  const childrenOf = new Map<string, FleetMember[]>();
  for (const member of fleet) {
    if (member.parent === null) continue;
    childrenOf.set(member.parent, [...(childrenOf.get(member.parent) ?? []), member]);
  }
  const root = fleet.find((member) => member.parent === null);
  if (root === undefined) return <p className="text-soft">No names yet.</p>;

  return (
    <ul className="name-tree">
      <Branch member={root} board={{ guard, childrenOf, payees, isEmpty: fleet.length < 2 }} />
    </ul>
  );
}
