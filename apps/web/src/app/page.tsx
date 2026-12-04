import { deployment } from '@canopypay/sdk';
import { Suspense } from 'react';

import { FleetTree } from '@/components/fleet-tree';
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

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 pt-16 pb-24">
      <p className="text-sm tracking-wide text-soft">Canopy, live on Ethereum Sepolia</p>
      <h1 className="mt-3 max-w-4xl font-serif text-6xl leading-none tracking-tight sm:text-8xl">
        The fleet.
      </h1>
      <p className="mt-6 max-w-xl text-lg text-soft">
        The budget tree is the name tree. Every name below {deployment.rootName} spends from the
        budget of the name above it.
      </p>

      <section className="mt-20" aria-labelledby="fleet-heading">
        <SectionHead id="fleet-heading" step="01 / 03" title="Names and budgets" />
        <Suspense fallback={<Loading what="the fleet" />}>
          <FleetTree />
        </Suspense>
      </section>

      <section className="mt-20" aria-labelledby="proposals-heading">
        <SectionHead id="proposals-heading" step="02 / 03" title="Waiting for approval" />
        <Suspense fallback={<Loading what="proposals" />}>
          <PendingProposals />
        </Suspense>
      </section>

      <section className="mt-20" aria-labelledby="attempts-heading">
        <SectionHead id="attempts-heading" step="03 / 03" title="Payment attempts" />
        <Suspense fallback={<Loading what="payment attempts" />}>
          <PayAttempts />
        </Suspense>
      </section>
    </main>
  );
}
