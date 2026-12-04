import { Suspense } from 'react';
import type { Address } from 'viem';

import { FleetTree } from '@/components/fleet-tree';
import { ManagePanel } from '@/components/manage-panel';
import { PayAttempts } from '@/components/pay-attempts';
import { PendingProposals } from '@/components/pending-proposals';
import { SectionHead } from '@/components/section-head';

function Loading({ what }: Readonly<{ what: string }>) {
  return (
    <p className="text-soft" role="status">
      Reading {what} from Sepolia…
    </p>
  );
}

/** Everything one organisation's Guard knows: names, proposals, payments, and its controls. */
export function Dashboard({ guard, rootName }: Readonly<{ guard: Address; rootName: string }>) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 pt-16 pb-24">
      <p className="text-sm tracking-wide text-soft">{rootName}, live on Ethereum Sepolia</p>
      <h1 className="mt-3 max-w-4xl font-serif text-6xl leading-none tracking-tight sm:text-8xl">
        The fleet.
      </h1>
      <p className="mt-6 max-w-xl text-lg text-soft">The budget tree is the name tree.</p>

      <section className="mt-20" aria-labelledby="fleet-heading">
        <SectionHead id="fleet-heading" step="01 / 04" title="Names and budgets" />
        <Suspense fallback={<Loading what="the fleet" />}>
          <FleetTree guard={guard} />
        </Suspense>
      </section>

      <section className="mt-20" aria-labelledby="proposals-heading">
        <SectionHead id="proposals-heading" step="02 / 04" title="Waiting for approval" />
        <Suspense fallback={<Loading what="proposals" />}>
          <PendingProposals guard={guard} />
        </Suspense>
      </section>

      <section className="mt-20" aria-labelledby="attempts-heading">
        <SectionHead id="attempts-heading" step="03 / 04" title="Payment attempts" />
        <Suspense fallback={<Loading what="payment attempts" />}>
          <PayAttempts guard={guard} />
        </Suspense>
      </section>

      <section className="mt-20" aria-labelledby="manage-heading">
        <SectionHead id="manage-heading" step="04 / 04" title="Manage" />
        <ManagePanel guard={guard} rootName={rootName} />
      </section>
    </main>
  );
}
