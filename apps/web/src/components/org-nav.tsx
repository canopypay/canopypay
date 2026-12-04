'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SECTIONS = [
  { path: '', label: 'Overview' },
  { path: '/agents', label: 'Agents' },
  { path: '/payees', label: 'Payees' },
  { path: '/payments', label: 'Payments' },
  { path: '/approvals', label: 'Approvals' },
] as const;

/** The features of one organisation. A column on wide screens, a scrolling row on narrow ones. */
export function OrgNav({ guard }: Readonly<{ guard: string }>) {
  const pathname = usePathname();
  const base = `/g/${guard}`;

  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
      {SECTIONS.map(({ path, label }) => {
        const href = `${base}${path}`;
        const isCurrent = pathname === href;
        return (
          <li key={label}>
            <Link
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`block rounded-md px-3 py-2 whitespace-nowrap ${
                isCurrent ? 'bg-white/10 font-medium text-accent' : 'text-soft hover:text-ink'
              }`}
            >
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
