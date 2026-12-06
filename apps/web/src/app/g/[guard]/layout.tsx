import { deployment } from '@canopypay/sdk';
import { type ReactNode, Suspense } from 'react';
import { isAddressEqual } from 'viem';

import { OrgNav } from '@/components/org-nav';
import { orgOf, type OrgProps } from '@/lib/org';
import { getPendingProposals } from '@/lib/queries';

async function OrgHead({ params }: Readonly<OrgProps>) {
  const target = await orgOf(params);
  const proposals = await getPendingProposals(target.guard);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-4xl font-light tracking-tight [overflow-wrap:anywhere]">
          {target.rootName}
        </p>
        {isAddressEqual(target.guard, deployment.guard) && (
          <p className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-soft">Demo</p>
        )}
      </div>
      <nav aria-label="Organisation" className="mt-6">
        <OrgNav guard={target.guard} badges={{ Activity: proposals.length }} />
      </nav>
    </>
  );
}

export default function OrgLayout({
  children,
  params,
}: Readonly<OrgProps & { children: ReactNode }>) {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-10 pb-24">
      <Suspense fallback={<p className="text-soft">…</p>}>
        <OrgHead params={params} />
      </Suspense>
      <main className="mt-10 min-w-0">{children}</main>
    </div>
  );
}
