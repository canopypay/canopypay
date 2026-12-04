'use client';

export default function DashboardError({ reset }: Readonly<{ reset: () => void }>) {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="text-xl font-semibold">Could not read the chain</h1>
      <p className="mt-2 text-neutral-600">
        The Sepolia endpoint or the explorer did not answer. Nothing was changed.
      </p>
      <button
        type="button"
        className="mt-4 rounded bg-neutral-900 px-4 py-2 text-white"
        onClick={reset}
      >
        Try again
      </button>
    </main>
  );
}
