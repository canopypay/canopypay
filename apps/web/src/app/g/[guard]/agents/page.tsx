import { Suspense } from 'react';

import { FleetTree } from '@/components/fleet-tree';
import { Loading, PageHead } from '@/components/page-head';
import { orgOf, type OrgProps } from '@/lib/org';

async function Agents({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  return <FleetTree guard={guard} />;
}

export default function AgentsPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead title="Agents" purpose="Each agent is a name with a weekly budget." />
      <Suspense fallback={<Loading />}>
        <Agents params={params} />
      </Suspense>
    </>
  );
}
