'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SECTIONS = [
  { path: '', label: 'Board' },
  { path: '/activity', label: 'Activity' },
] as const;

type Section = (typeof SECTIONS)[number]['label'];

/** How many things wait for a decision in a section. */
export type Badges = Partial<Record<Section, number>>;

function Badge({ value }: Readonly<{ value: number }>) {
  return (
    <span className="min-w-4 rounded-full bg-red-700 px-1 text-center text-[10px] leading-4 font-semibold text-white">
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
    <ul className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white/5 p-1">
      {SECTIONS.map(({ path, label }) => {
        const href = `${base}${path}`;
        const isCurrent = pathname.toLowerCase() === href.toLowerCase();
        const badge = badges[label];
        return (
          <li key={label}>
            <Link
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm whitespace-nowrap transition-colors ${
                isCurrent ? 'bg-white/10 text-ink' : 'text-soft hover:text-ink'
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
