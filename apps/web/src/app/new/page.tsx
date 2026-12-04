import type { Metadata } from 'next';

import { LaunchForm } from '@/components/launch-form';

export const metadata: Metadata = {
  title: 'Start yours | Canopy',
  description: 'Register a name and get a Guard you own, in two transactions.',
};

export default function NewPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 pt-16 pb-24">
      <p className="text-sm tracking-wide text-soft">Two transactions, test money</p>
      <h1 className="mt-3 mb-6 font-serif text-6xl leading-none tracking-tight sm:text-8xl">
        Start yours.
      </h1>
      <p className="max-w-xl text-lg text-soft">A name, a Guard you own, and a treasury.</p>
      <LaunchForm />
    </main>
  );
}
