import { Suspense } from 'react';

import { ActionForm } from '@/components/action-form';
import { Loading, PageHead } from '@/components/page-head';
import { formatAmount } from '@/lib/format';
import { orgOf, type OrgProps } from '@/lib/org';
import { getOwner, getTreasury } from '@/lib/queries';

async function Faucet({ params }: Readonly<OrgProps>) {
  const { guard } = await orgOf(params);
  const [treasury, owner] = await Promise.all([getTreasury(guard), getOwner(guard)]);

  return (
    <>
      <p className="mb-6 font-serif text-4xl leading-none tabular-nums">
        {formatAmount(treasury)}
        <span className="font-sans text-sm text-soft"> USDC in the treasury</span>
      </p>
      <ActionForm action="fund" guard={guard} owner={owner} agents={[]} payees={[]} />
    </>
  );
}

export default function FaucetPage({ params }: Readonly<OrgProps>) {
  return (
    <>
      <PageHead title="Faucet" purpose="Free test USDC for this treasury." />
      <Suspense fallback={<Loading />}>
        <Faucet params={params} />
      </Suspense>
    </>
  );
}
