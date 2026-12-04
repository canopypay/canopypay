import { Suspense } from 'react';

import { ActionForm } from '@/components/action-form';
import { FleetTree } from '@/components/fleet-tree';
import { Loading, PageHead } from '@/components/page-head';
import { orgOf, type OrgProps } from '@/lib/org';
import { getOwner } from '@/lib/queries';

async function Agents({ params }: Readonly<OrgProps>) {
  const { guard, rootName } = await orgOf(params);
  return (
    <div className="grid items-start gap-8 xl:grid-cols-[1fr_22rem]">
      <FleetTree guard={guard} />
      <ActionForm
        action="agent"
        guard={guard}
        rootName={rootName}
        owner={await getOwner(guard)}
        agents={[]}
        payees={[]}
      />
    </div>
  );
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
