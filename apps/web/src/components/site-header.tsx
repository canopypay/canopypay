import Image from 'next/image';
import Link from 'next/link';

import { ConnectButton } from './connect-button';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/70 backdrop-blur-xl">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4"
      >
        <Link href="/" className="flex items-center gap-2 text-2xl">
          <Image src="/logo-192.png" alt="" width={28} height={28} />
          Canopy
        </Link>
        <ul className="flex items-center gap-5 text-sm">
          <li className="max-sm:hidden">
            <Link href="/" className="hover:text-accent">
              Demo
            </Link>
          </li>
          <li>
            <Link href="/rob" className="hover:text-accent">
              Try to rob it
            </Link>
          </li>
          <li>
            <Link href="/new" className="hover:text-accent">
              Start yours
            </Link>
          </li>
          <li className="max-sm:hidden">
            <ConnectButton />
          </li>
        </ul>
      </nav>
    </header>
  );
}
