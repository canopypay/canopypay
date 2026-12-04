import Image from 'next/image';
import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="border-b border-neutral-200">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-4"
      >
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Image src="/logo-192.png" alt="" width={28} height={28} />
          Canopy
        </Link>
        <ul className="flex gap-6 text-sm">
          <li>
            <Link href="/" className="hover:underline">
              Dashboard
            </Link>
          </li>
          <li>
            <Link href="/rob" className="hover:underline">
              Try to rob it
            </Link>
          </li>
          <li className="max-sm:hidden">
            <a href="https://canopypay.site" className="hover:underline">
              About
            </a>
          </li>
          <li className="max-sm:hidden">
            <a href="https://github.com/canopypay/canopypay" className="hover:underline">
              GitHub
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
}
