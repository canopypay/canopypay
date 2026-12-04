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

/** The features of one organisation, as a row of tabs that scrolls on narrow screens. */
export function OrgNav({ guard, badges }: Readonly<{ guard: string; badges: Badges }>) {
  const pathname = usePathname();
  const base = `/g/${guard}`;

  return (
    <ul className="flex gap-6 overflow-x-auto">
      {SECTIONS.map(({ path, label }) => {
        const href = `${base}${path}`;
        const isCurrent = pathname === href;
        const badge = badges[label];
        return (
          <li key={label}>
            <Link
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex items-center gap-2 border-b-2 py-3 whitespace-nowrap ${
                isCurrent
                  ? 'border-accent text-accent'
                  : 'border-transparent text-soft hover:text-ink'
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
