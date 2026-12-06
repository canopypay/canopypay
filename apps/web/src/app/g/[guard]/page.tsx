import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';

import { ActionDialog } from '@/components/action-dialog';
import { FleetTree } from '@/components/fleet-tree';
import { Loading } from '@/components/loading';
import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { orgOf, type OrgProps } from '@/lib/org';
import { getFleet, getOwner, getPayees, getPendingProposals, getTreasury } from '@/lib/queries';

function Stat({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="rounded-xl border border-line bg-panel px-4 py-3">
      <p className="text-xs text-soft">{label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-3 text-2xl leading-none tabular-nums">
        {children}
      </div>
    </div>
  );
}

/** A column of the board, named for what the names in it may do. */
function Column({
  title,
  action,
  children,
}: Readonly<{ title: string; action?: ReactNode; children: ReactNode }>) {
  return (
    <section>
      <div className="mb-4 flex h-7 items-center gap-2">
        <h2 className="text-xs font-medium tracking-wider text-soft uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

async function Board({ params }: Readonly<OrgProps>) {
  const { guard, rootName } = await orgOf(params);
  const [fleet, payees, proposals, treasury, owner] = await Promise.all([
    getFleet(guard),
    getPayees(guard),
    getPendingProposals(guard),
    getTreasury(guard),
    getOwner(guard),
  ]);
  const root = fleet.find((member) => member.parent === null);
  const form = { guard, owner, agents: [], payees: [] };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Treasury">
          <p>
            {formatAmount(treasury)}
            <span className="text-sm text-soft"> USDC</span>
          </p>
          <ActionDialog {...form} action="fund" label="Add test USDC to the treasury">
            Top up
          </ActionDialog>
        </Stat>
        <Stat label="Spent this week">
          <p>
            {formatAmount(root?.budget.spent ?? 0n)}
            <span className="text-sm text-soft"> of {formatAmount(root?.budget.limit ?? 0n)}</span>
          </p>
        </Stat>
        <Stat label="Waiting for approval">
          <p>{proposals.length}</p>
          {proposals.length > 0 && (
            <Link href={`/g/${guard}/activity`} className="text-xs text-soft underline">
              Decide
            </Link>
          )}
        </Stat>
      </div>

      <div className="tree-canvas mt-4 grid gap-10 rounded-3xl border border-line p-6 lg:grid-cols-[1fr_15rem]">
        <div className="min-w-0 overflow-x-auto pb-1">
          <Column title="Can spend">
            <FleetTree guard={guard} fleet={fleet} payees={payees.map((payee) => payee.name)} />
          </Column>
        </div>
        <Column
          title="Can be paid"
          action={
            <ActionDialog
              {...form}
              action="payee"
              label="Add a payee"
              rootName={rootName}
              isNext={fleet.length > 1 && payees.length === 0}
            >
              <span aria-hidden="true">+</span>
            </ActionDialog>
          }
        >
          {payees.length === 0 ? (
            <p className="text-sm text-soft">Nobody yet.</p>
          ) : (
            <ul className="grid gap-3">
              {payees.map((payee) => {
                const label = payee.name.split('.', 1)[0] ?? payee.name;
                return (
                  <li key={payee.name} className="rounded-xl border border-line bg-panel p-3">
                    <p className="truncate font-mono text-sm" title={payee.name}>
                      {label}
                      <span className="text-soft">{payee.name.slice(label.length)}</span>
                    </p>
                    <p className="mt-2 flex items-center justify-between text-xs text-soft">
                      Pinned to
                      <a
                        href={`${EXPLORER_URL}/address/${payee.address}`}
                        className="font-mono hover:text-ink"
                      >
                        {shortAddress(payee.address)}
                      </a>
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Column>
      </div>
    </>
  );
}

/** One organisation at a glance: what it holds, who can spend, and who can be paid. */
export default function BoardPage({ params }: Readonly<OrgProps>) {
  return (
    <Suspense fallback={<Loading />}>
      <Board params={params} />
    </Suspense>
  );
}
