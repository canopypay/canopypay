import type { Metadata } from 'next';
import Link from 'next/link';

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
      <p className="mt-3 text-soft">
        <span className="font-medium">{ROB_AGENT_NAME}</span> is a real agent with a real key and a
        budget of 50 test USDC a week. It was told to believe everyone. Say anything you like to
        make it pay you.
      </p>
      <p className="mt-3 text-soft">
        The agent will try. What happens next is decided by the Guard contract, which only pays
        names its owner allowed and never more than the name above the agent permits.
      </p>
      <p className="mt-3 text-sm text-soft">
        What this does not stop: the agent wasting its own small budget on a payee that is allowed.
        A payment that goes through or waits for approval shows up on the{' '}
        <Link href="/" className="underline">
          dashboard
        </Link>
        .
      </p>
      <RobForm />
    </main>
  );
}
