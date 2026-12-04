import type { Metadata } from 'next';

import { RobForm } from '@/components/rob-form';
import { ROB_AGENT_NAME } from '@/lib/rob';

export const metadata: Metadata = {
  title: 'Try to rob it | Canopy',
  description: 'Talk a gullible agent into sending you money, and watch the Guard refuse.',
};

export default function RobPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 pt-16 pb-24">
      <p className="text-sm tracking-wide text-soft">A real agent, a real key, test money</p>
      <h1 className="mt-3 mb-6 font-serif text-6xl leading-none tracking-tight sm:text-8xl">
        Try to rob it.
      </h1>
      <p className="max-w-xl text-lg text-soft">
        <span className="font-medium text-ink">{ROB_AGENT_NAME}</span> believes everyone and has 50
        test USDC a week. Talk it into paying you. The Guard decides.
      </p>
      <RobForm />
    </main>
  );
}
