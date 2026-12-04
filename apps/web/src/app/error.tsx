'use client';

export default function DashboardError({ reset }: Readonly<{ reset: () => void }>) {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="font-serif text-3xl">Could not read the chain</h1>
      <p className="mt-2 text-soft">
        The Sepolia endpoint or the explorer did not answer. Nothing was changed.
      </p>
      <button
        type="button"
        className="mt-4 rounded bg-accent px-4 py-2 font-medium text-bg"
        onClick={reset}
      >
        Try again
      </button>
    </main>
  );
}
