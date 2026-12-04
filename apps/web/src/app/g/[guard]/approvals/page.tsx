import { Suspense } from 'react';

import { Loading, PageHead } from '@/components/page-head';
import { PendingProposals } from '@/components/pending-proposals';
import { orgOf, type OrgProps } from '@/lib/org';

async function Approvals({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  return <PendingProposals guard={guard} />;
}

export default function ApprovalsPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead
        title="Approvals"
        purpose="Payments above an agent's automatic limit wait here for the name above it."
      />
      <Suspense fallback={<Loading />}>
        <Approvals params={params} />
      </Suspense>
    </>
  );
}
