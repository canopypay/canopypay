import Link from 'next/link';
import { Suspense } from 'react';

import { ActionForm } from '@/components/action-form';
import { Loading, PageHead } from '@/components/page-head';
import { PayAttempts } from '@/components/pay-attempts';
import { formatAmount } from '@/lib/format';
import { orgOf, type OrgProps } from '@/lib/org';
import {
  getFleet,
  getOwner,
  getPayAttempts,
  getPayees,
  getPendingProposals,
  getTreasury,
} from '@/lib/queries';

const RECENT = 5;

function Tile({ label, value, unit }: Readonly<{ label: string; value: string; unit?: string }>) {
  return (
    <div className="rounded-2xl border border-line bg-white/5 p-5">
      <p className="text-sm text-soft">{label}</p>
      <p className="mt-2 font-serif text-4xl leading-none tabular-nums">
        {value}
        {unit !== undefined && <span className="font-sans text-sm text-soft"> {unit}</span>}
      </p>
    </div>
  );
}

async function Overview({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  const [fleet, payees, attempts, proposals, treasury, owner] = await Promise.all([
    getFleet(guard),
    getPayees(guard),
    getPayAttempts(guard),
    getPendingProposals(guard),
    getTreasury(guard),
    getOwner(guard),
  ]);
  const root = fleet.find((member) => member.parent === null);
  const agents = fleet.filter((member) => member.parent !== null);
  const base = `/g/${guard}`;
  const steps = [
    { label: 'Add an agent', href: `${base}/agents`, isDone: agents.length > 0 },
    { label: 'Add a payee', href: `${base}/payees`, isDone: payees.length > 0 },
    { label: 'Make a payment', href: `${base}/payments`, isDone: attempts.length > 0 },
  ];
  const next = steps.find((step) => !step.isDone);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Treasury" value={formatAmount(treasury)} unit="USDC" />
        <Tile
          label="Spent this week"
          value={formatAmount(root?.budget.spent ?? 0n)}
          unit={`of ${formatAmount(root?.budget.limit ?? 0n)}`}
        />
        <Tile label="Agents" value={String(agents.length)} />
        <Tile label="Waiting for approval" value={String(proposals.length)} />
      </div>

      {next !== undefined && (
        <section aria-labelledby="start-heading" className="mt-10">
          <h2 id="start-heading" className="font-serif text-3xl">
            Get started
          </h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.label}>
                <Link
                  href={step.href}
                  className={`block rounded-2xl border p-5 ${
                    step === next ? 'border-accent bg-white/10' : 'border-line bg-white/5'
                  }`}
                >
                  <span className="text-sm text-soft">
                    {step.isDone ? 'Done' : `Step ${index + 1}`}
                  </span>
                  <span
                    className={`mt-1 block font-serif text-2xl ${step.isDone ? 'text-soft line-through' : ''}`}
                  >
                    {step.label}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mt-10">
        <ActionForm action="fund" guard={guard} owner={owner} agents={[]} payees={[]} />
      </div>

      <section aria-labelledby="recent-heading" className="mt-10">
        <div className="flex items-baseline justify-between">
          <h2 id="recent-heading" className="font-serif text-3xl">
            Recent payments
          </h2>
          <Link href={`${base}/payments`} className="text-sm text-soft underline">
            All payments
          </Link>
        </div>
        <div className="mt-4">
          <PayAttempts guard={guard} limit={RECENT} />
        </div>
      </section>
    </>
  );
}

export default function OverviewPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead title="Overview" purpose="What this organisation holds and what its agents did." />
      <Suspense fallback={<Loading />}>
        <Overview params={params} />
      </Suspense>
    </>
  );
}
