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

async function OrgHead({ params }: Readonly<OrgProps>) {
  const target = await orgOf(params);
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
      <nav aria-label="Organisation" className="mt-6 border-b border-line">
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
    <div className="mx-auto w-full max-w-6xl px-6 pt-10 pb-24">
      <Suspense fallback={<p className="text-soft">…</p>}>
        <OrgHead params={params} />
      </Suspense>
      <main className="mt-10 min-w-0">{children}</main>
    </div>
  );
}
