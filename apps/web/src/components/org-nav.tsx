'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SECTIONS = [
  { path: '', label: 'Overview' },
  { path: '/agents', label: 'Agents' },
  { path: '/payees', label: 'Payees' },
  { path: '/payments', label: 'Payments' },
  { path: '/approvals', label: 'Approvals' },
  { path: '/faucet', label: 'Faucet' },
] as const;

export type Section = (typeof SECTIONS)[number]['label'];

/** What needs doing in a section: a count, or `true` for "this is the next step". */
export type Badges = Partial<Record<Section, number | true>>;

function Badge({ value }: Readonly<{ value: number | true }>) {
  if (value === true) {
    return (
      <span className="size-1.5 rounded-full bg-red-500">
        <span className="sr-only">Next step</span>
      </span>
    );
  }
  return (
    <span className="min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] leading-4 font-semibold text-white">
      {value}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/** The features of one organisation. A column on wide screens, a scrolling row on narrow ones. */
export function OrgNav({ guard, badges }: Readonly<{ guard: string; badges: Badges }>) {
  const pathname = usePathname();
  const base = `/g/${guard}`;

  return (
    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
      {SECTIONS.map(({ path, label }) => {
        const href = `${base}${path}`;
        const isCurrent = pathname === href;
        const badge = badges[label];
        return (
          <li key={label}>
            <Link
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex items-center justify-between gap-3 rounded-md px-3 py-2 whitespace-nowrap ${
                isCurrent ? 'bg-white/10 font-medium text-accent' : 'text-soft hover:text-ink'
              }`}
            >
              {label}
              {badge !== undefined && badge !== 0 && <Badge value={badge} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
