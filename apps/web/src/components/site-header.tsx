import Image from 'next/image';
import Link from 'next/link';

function Rule() {
  return <li aria-hidden="true" className="h-px w-10 bg-line max-md:hidden" />;
}

export function SiteHeader() {
  return (
    <header>
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6"
      >
        <Link href="/" className="flex items-center gap-2 font-serif text-2xl">
          <Image src="/logo-192.png" alt="" width={28} height={28} />
          Canopy
        </Link>
        <ul className="flex items-center gap-4 text-sm">
          <li>
            <Link href="/" className="hover:text-accent">
              Fleet
            </Link>
          </li>
          <Rule />
          <li>
            <Link href="/new" className="hover:text-accent">
              Start yours
            </Link>
          </li>
          <Rule />
          <li>
            <Link href="/rob" className="hover:text-accent">
              Try to rob it
            </Link>
          </li>
          <Rule />
          <li className="max-sm:hidden">
            <a href="https://canopypay.site" className="hover:text-accent">
              About
            </a>
          </li>
          <Rule />
          <li className="max-sm:hidden">
            <a href="https://github.com/canopypay/canopypay" className="hover:text-accent">
              GitHub
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
}
