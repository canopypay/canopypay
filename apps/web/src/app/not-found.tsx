import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl">Nothing here</h1>
      <p className="mt-2 text-soft">This address is not a page, or not a Guard made by Canopy.</p>
      <p className="mt-6 flex gap-5">
        <Link href="/" className="text-accent underline underline-offset-4">
          Open the demo
        </Link>
        <Link href="/new" className="text-accent underline underline-offset-4">
          Start yours
        </Link>
      </p>
    </main>
  );
}
