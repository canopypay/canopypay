import { deployment } from '@canopypay/sdk';
import { Suspense } from 'react';

import { FleetTree } from '@/components/fleet-tree';
import { PayAttempts } from '@/components/pay-attempts';
import { PendingProposals } from '@/components/pending-proposals';

function Loading({ what }: Readonly<{ what: string }>) {
  return (
    <p className="py-4 text-soft" role="status">
      Reading {what} from Sepolia…
    </p>
  );
}

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="font-serif text-5xl tracking-tight">The fleet</h1>
      <p className="mt-2 text-soft">
        The budget tree is the name tree. Every name below {deployment.rootName} spends from the
        budget of the name above it.
      </p>

      <section className="mt-10" aria-labelledby="fleet-heading">
        <h2 id="fleet-heading" className="font-serif text-2xl">
          Names and budgets
        </h2>
        <Suspense fallback={<Loading what="the fleet" />}>
          <FleetTree />
        </Suspense>
      </section>

      <section className="mt-10" aria-labelledby="proposals-heading">
        <h2 id="proposals-heading" className="font-serif text-2xl">
          Waiting for approval
        </h2>
        <Suspense fallback={<Loading what="proposals" />}>
          <PendingProposals />
        </Suspense>
      </section>

      <section className="mt-10" aria-labelledby="attempts-heading">
        <h2 id="attempts-heading" className="font-serif text-2xl">
          Payment attempts
        </h2>
        <Suspense fallback={<Loading what="payment attempts" />}>
          <PayAttempts />
        </Suspense>
      </section>
    </main>
  );
}
