import { deployment } from '@canopypay/sdk';
import { type ReactNode, Suspense } from 'react';
import { isAddressEqual } from 'viem';

import { OrgNav } from '@/components/org-nav';
import { orgOf, type OrgProps } from '@/lib/org';

async function Sidebar({ params }: Readonly<OrgProps>) {
  const target = await orgOf(params);
  return (
    <>
      <p className="px-3 font-mono text-sm break-words">{target.rootName}</p>
      {isAddressEqual(target.guard, deployment.guard) && (
        <p className="mt-1 px-3 text-xs tracking-wider text-soft uppercase">Demo</p>
      )}
      <nav aria-label="Organisation" className="mt-4">
        <OrgNav guard={target.guard} />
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
