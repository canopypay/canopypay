import { Suspense } from 'react';
import type { Address } from 'viem';

import { ActionForm } from '@/components/action-form';
import { Loading, PageHead } from '@/components/page-head';
import { PayAttempts } from '@/components/pay-attempts';
import { orgOf, type OrgProps } from '@/lib/org';
import { getFleet, getOwner, getPayees } from '@/lib/queries';

async function Payments({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  const [fleet, payees, owner] = await Promise.all([
    getFleet(guard),
    getPayees(guard),
    getOwner(guard),
  ]);
  const agents: { name: string; address: Address }[] = [];
  for (const { name, parent, address } of fleet) {
    if (parent !== null && address !== null) agents.push({ name, address });
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_20rem]">
      <PayAttempts guard={guard} />
      <ActionForm
        action="pay"
        guard={guard}
        owner={owner}
        agents={agents}
        payees={payees.map((payee) => payee.name)}
      />
    </div>
  );
}

export default function PaymentsPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead title="Payments" purpose="Every attempt by an agent, paid or refused." />
      <Suspense fallback={<Loading />}>
        <Payments params={params} />
      </Suspense>
    </>
  );
}
