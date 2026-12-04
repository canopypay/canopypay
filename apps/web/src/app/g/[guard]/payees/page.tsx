import { Suspense } from 'react';

import { ActionForm } from '@/components/action-form';
import { NameCard } from '@/components/name-card';
import { Loading, PageHead } from '@/components/page-head';
import { EXPLORER_URL } from '@/lib/chain';
import { shortAddress } from '@/lib/format';
import { orgOf, type OrgProps } from '@/lib/org';
import { getOwner, getPayees } from '@/lib/queries';

async function Payees({ params }: Readonly<OrgProps>) {
  const { guard, rootName } = await orgOf(params);
  const [payees, owner] = await Promise.all([getPayees(guard), getOwner(guard)]);

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[1fr_22rem]">
      {payees.length === 0 ? (
        <p className="text-soft">No payees yet. Agents cannot pay anyone.</p>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2">
          {payees.map((payee) => (
            <li key={payee.name}>
              <NameCard
                tone="green"
                kicker="Payee"
                title={payee.name.split('.', 1)[0] ?? payee.name}
                bubble={payee.name}
              >
                <p className="mt-4 text-sm">
                  Pinned to{' '}
                  <a
                    href={`${EXPLORER_URL}/address/${payee.address}`}
                    className="font-mono underline underline-offset-2"
                  >
                    {shortAddress(payee.address)}
                  </a>
                </p>
              </NameCard>
            </li>
          ))}
        </ul>
      )}
      <ActionForm
        action="payee"
        guard={guard}
        rootName={rootName}
        owner={owner}
        agents={[]}
        payees={[]}
      />
    </div>
  );
}

export default function PayeesPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead title="Payees" purpose="The only names agents are allowed to pay." />
      <Suspense fallback={<Loading />}>
        <Payees params={params} />
      </Suspense>
    </>
  );
}
