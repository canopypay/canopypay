'use client';

import {
  isLabelAvailable,
  launchOrganisation,
  type Organisation,
  readCommitmentAge,
  readOrganisationsOf,
  reserveName,
  TOKEN_DECIMALS,
} from '@canopypay/sdk';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { type Hex, parseUnits, toHex } from 'viem';

import { fieldOf } from '@/lib/form';
import { connectWallet, explain } from '@/lib/wallet';

const LABEL_PATTERN = '[a-z0-9-]{3,40}';
const WEEK = 7n * 86_400n;
const PAYEE_COOLDOWN = 2n * 86_400n;
/** Extra seconds after the commitment age, so the block that includes the launch is late enough. */
const WAIT_MARGIN_SECONDS = 15;
const STEPS = ['Reserve the name', 'Wait a minute', 'Launch the Guard'] as const;
const INPUT = 'mt-2 w-full rounded-lg border border-line bg-transparent p-3';

function wait(seconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, seconds * 1000);
  });
}

export function LaunchForm() {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('Needs a little Sepolia ETH for gas.');
  /** Index into STEPS of the step in progress; -1 before the visitor starts. */
  const [step, setStep] = useState(-1);
  const [organisations, setOrganisations] = useState<Organisation[] | null>(null);

  async function launch(label: string, limit: bigint): Promise<void> {
    const { client, wallet } = await connectWallet();
    if (!(await isLabelAvailable(client, label))) throw new Error(`${label}.eth is taken.`);

    const secret: Hex = toHex(crypto.getRandomValues(new Uint8Array(32)));
    setStep(0);
    setMessage('Confirm the reservation in your wallet.');
    await reserveName(client, wallet, label, secret);

    const seconds = Number(await readCommitmentAge(client)) + WAIT_MARGIN_SECONDS;
    setStep(1);
    setMessage(`ENS asks for a ${seconds} second wait. Keep this tab open.`);
    await wait(seconds);

    setStep(2);
    setMessage('Confirm the launch in your wallet.');
    const { guard } = await launchOrganisation(client, wallet, {
      label,
      secret,
      terms: { rootLimit: limit, rootPeriod: WEEK, payeeCooldown: PAYEE_COOLDOWN, treasury: limit },
    });
    router.push(`/g/${guard}`);
  }

  async function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const limit = parseUnits(fieldOf(form, 'limit'), TOKEN_DECIMALS);
    setIsBusy(true);
    try {
      await launch(fieldOf(form, 'label'), limit);
    } catch (error) {
      setMessage(explain(error));
      setStep(-1);
      setIsBusy(false);
    }
  }

  async function onFindMine() {
    try {
      const { client, wallet } = await connectWallet();
      setOrganisations(await readOrganisationsOf(client, wallet.account.address));
    } catch (error) {
      setMessage(explain(error));
    }
  }

  return (
    <div>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="mt-10 rounded-2xl border border-line bg-panel p-6"
      >
        <label htmlFor="label" className="block font-medium">
          Name
        </label>
        <div className="flex items-baseline gap-2">
          <input
            id="label"
            name="label"
            required
            pattern={LABEL_PATTERN}
            title="3 to 40 lowercase letters, digits or hyphens"
            autoComplete="off"
            placeholder="acme"
            className={INPUT}
          />
          <span className="font-mono text-soft">.eth</span>
        </div>

        <label htmlFor="limit" className="mt-5 block font-medium">
          Weekly limit and treasury, test USDC
        </label>
        <input
          id="limit"
          name="limit"
          type="number"
          required
          min={1}
          max={10_000}
          defaultValue={1000}
          className={INPUT}
        />

        <button
          type="submit"
          disabled={isBusy}
          className="mt-5 rounded-lg bg-accent px-5 py-2.5 font-medium text-black disabled:opacity-50"
        >
          {isBusy ? 'Launching…' : 'Launch'}
        </button>
        <ol className="mt-6 grid gap-2 sm:grid-cols-3">
          {STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={index === step ? 'step' : undefined}
              className={`rounded-lg border px-3 py-2 text-sm ${
                index === step ? 'border-accent text-ink' : 'border-line text-soft'
              } ${index < step ? 'line-through' : ''}`}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>
        <p aria-live="polite" className="mt-3 min-h-6 text-sm text-soft">
          {message}
        </p>
      </form>

      <button
        type="button"
        onClick={() => void onFindMine()}
        className="mt-8 text-sm text-soft underline underline-offset-2"
      >
        Already started one? Find it with your wallet
      </button>
      {organisations !== null && (
        <ul className="mt-3 space-y-1">
          {organisations.length === 0 && <li className="text-soft">None for this wallet.</li>}
          {organisations.map((organisation) => (
            <li key={organisation.guard}>
              <Link href={`/g/${organisation.guard}`} className="font-mono underline">
                {organisation.rootName}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
