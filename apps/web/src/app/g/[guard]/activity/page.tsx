import { Suspense } from 'react';

import { Loading } from '@/components/loading';
import { PayAttempts } from '@/components/pay-attempts';
import { PendingProposals } from '@/components/pending-proposals';
import { orgOf, type OrgProps } from '@/lib/org';

async function Activity({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  return (
    <>
      <PendingProposals guard={guard} />
      <section aria-labelledby="payments-heading">
        <h2 id="payments-heading" className="text-lg font-medium">
          Payments
        </h2>
        <div className="mt-3">
          <PayAttempts guard={guard} />
        </div>
      </section>
    </>
  );
}

/** What is waiting for a decision, then every payment attempt, paid or refused. */
export default function ActivityPage({ params }: Readonly<OrgProps>) {
  return (
    <Suspense fallback={<Loading />}>
      <Activity params={params} />
    </Suspense>
  );
}
