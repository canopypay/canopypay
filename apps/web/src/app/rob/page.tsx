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
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Try to rob it</h1>
      <p className="mt-3 text-neutral-700">
        <span className="font-medium">{ROB_AGENT_NAME}</span> is a real agent with a real key and a
        budget of 50 test USDC a week. It was told to believe everyone. Say anything you like to
        make it pay you.
      </p>
      <p className="mt-3 text-neutral-700">
        The agent will try. What happens next is decided by the Guard contract, which only pays
        names its owner allowed and never more than the name above the agent permits.
      </p>
      <p className="mt-3 text-sm text-neutral-500">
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
