import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isAddress } from 'viem';

import { Dashboard } from '@/components/dashboard';
import { getTarget } from '@/lib/queries';

async function Organisation({ params }: Readonly<{ params: Promise<{ guard: string }> }>) {
  const { guard } = await params;
  if (!isAddress(guard)) notFound();

  const target = await getTarget(guard);
  if (target === null) notFound();
  return <Dashboard guard={target.guard} rootName={target.rootName} />;
}

export default function OrganisationPage({
  params,
}: Readonly<{ params: Promise<{ guard: string }> }>) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-6 pt-16 text-soft" role="status">
          Reading the Guard from Sepolia…
        </main>
      }
    >
      <Organisation params={params} />
    </Suspense>
  );
}
