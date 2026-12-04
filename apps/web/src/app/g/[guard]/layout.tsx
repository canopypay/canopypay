import { deployment } from '@canopypay/sdk';
import { type ReactNode, Suspense } from 'react';
import { type Address, isAddressEqual } from 'viem';

import { type Badges, OrgNav } from '@/components/org-nav';
import { orgOf, type OrgProps } from '@/lib/org';
import { getFleet, getPayAttempts, getPayees, getPendingProposals } from '@/lib/queries';

/** Red marks in the sidebar: proposals to decide, and the next step of a new organisation. */
async function badgesOf(guard: Address): Promise<Badges> {
  const [fleet, payees, attempts, proposals] = await Promise.all([
    getFleet(guard),
    getPayees(guard),
    getPayAttempts(guard),
    getPendingProposals(guard),
  ]);
  const badges: Badges = { Approvals: proposals.length };
  if (fleet.length < 2) badges.Agents = true;
  else if (payees.length === 0) badges.Payees = true;
  else if (attempts.length === 0) badges.Payments = true;
  return badges;
}

async function Sidebar({ params }: Readonly<OrgProps>) {
  const target = await orgOf(params);
  return (
    <>
      <p className="mx-3 inline-block rounded-sm bg-accent px-2.5 py-1 font-mono text-sm font-semibold [overflow-wrap:anywhere] text-white">
        {target.rootName}
      </p>
      {isAddressEqual(target.guard, deployment.guard) && (
        <p className="mt-1 px-3 text-xs tracking-wider text-soft uppercase">Demo</p>
      )}
      <nav aria-label="Organisation" className="mt-4">
        <OrgNav guard={target.guard} badges={await badgesOf(target.guard)} />
      </nav>
    </>
  );
}

export default function OrgLayout({
  children,
  params,
}: Readonly<OrgProps & { children: ReactNode }>) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-6 pt-8 pb-24 lg:grid-cols-[15rem_1fr]">
      <aside className="lg:sticky lg:top-8 lg:self-start">
        <Suspense fallback={<p className="px-3 text-soft">…</p>}>
          <Sidebar params={params} />
        </Suspense>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
