'use client';

import {
  allowPayee,
  createName,
  fundTreasury,
  loadDeployment,
  pay,
  spawnChild,
  TOKEN_DECIMALS,
} from '@canopypay/sdk';
import { useRouter } from 'next/navigation';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
import { type Address, getAddress, parseUnits } from 'viem';

import { fieldOf } from '@/lib/form';
import { connectWallet, explain } from '@/lib/wallet';

const WEEK = 7n * 86_400n;
const CONFIRMATIONS = 2;
/** ponytail: public endpoints can serve a block or two behind; a fixed pause, retry on revert if it bites. */
const ENDPOINT_LAG_MS = 8000;
const INPUT = 'mt-1 w-full rounded-md border border-line bg-transparent px-3 py-2';

type Action = 'agent' | 'payee' | 'pay' | 'fund';

function amountOf(form: FormData, field: string): bigint {
  return parseUnits(fieldOf(form, field), TOKEN_DECIMALS);
}

/** Runs one action with the visitor's wallet and returns what to tell them. */
async function run(
  action: Action,
  form: FormData,
  guard: Address,
  rootName: string,
): Promise<string> {
  const { client, wallet } = await connectWallet();
  const target = await loadDeployment(client, guard);
  if (target === null) throw new Error('This is not a Canopy Guard.');
  const text = (field: string): string => fieldOf(form, field);

  switch (action) {
    case 'agent': {
      // ponytail: agents go directly under the root; deeper names are spawned by agents through the SDK.
      const { name } = await spawnChild(
        client,
        wallet,
        {
          parentName: rootName,
          label: text('label'),
          childAddress: getAddress(text('address')),
          limit: amountOf(form, 'limit'),
          period: WEEK,
          autoLimit: amountOf(form, 'auto'),
        },
        target,
      );
      return `${name} can now spend.`;
    }
    case 'payee': {
      const { name } = await createName(
        client,
        wallet,
        { parentName: rootName, label: text('label'), address: getAddress(text('address')) },
        target,
      );
      await new Promise((resolve) => {
        setTimeout(resolve, ENDPOINT_LAG_MS);
      });
      const hash = await allowPayee(client, wallet, name, target);
      await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
      return `${name} can now be paid.`;
    }
    case 'pay': {
      const hash = await pay(
        client,
        wallet,
        { agentName: text('agent'), payeeName: text('payee'), amount: amountOf(form, 'amount') },
        target,
      );
      await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
      return 'Sent. Above the automatic limit it waits for approval.';
    }
    case 'fund': {
      const hash = await fundTreasury(wallet, amountOf(form, 'amount'), target);
      await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
      return 'Treasury topped up.';
    }
  }
}

interface FieldProps {
  name: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'number';
}

function Field({ name, label, placeholder, type = 'text' }: Readonly<FieldProps>) {
  return (
    <label className="block text-sm">
      {label}
      <input
        name={name}
        type={type}
        required
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        placeholder={placeholder}
        autoComplete="off"
        className={INPUT}
      />
    </label>
  );
}

export function ManagePanel({ guard, rootName }: Readonly<{ guard: Address; rootName: string }>) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState('');

  async function onSubmit(action: Action, event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(action);
    setMessage('Confirm each step in your wallet.');
    try {
      setMessage(await run(action, form, guard, rootName));
      router.refresh();
    } catch (error) {
      setMessage(explain(error));
    }
    setBusy(null);
  }

  function card(action: Action, title: string, who: string, fields: ReactNode) {
    return (
      <form
        onSubmit={(event) => void onSubmit(action, event)}
        className="flex flex-col gap-3 rounded-2xl border border-line bg-white/5 p-6"
      >
        <div>
          <h3 className="font-serif text-2xl">{title}</h3>
          <p className="text-sm text-soft">{who}</p>
        </div>
        {fields}
        <button
          type="submit"
          disabled={busy !== null}
          className="mt-auto self-start rounded-md bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-50"
        >
          {busy === action ? 'Working…' : title}
        </button>
      </form>
    );
  }

  return (
    <div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {card(
          'agent',
          'Add agent',
          'Owner',
          <>
            <Field name="label" label="Label" placeholder="ops" />
            <Field name="address" label="Agent address" placeholder="0x…" />
            <Field name="limit" label="Weekly limit" type="number" placeholder="500" />
            <Field name="auto" label="Automatic up to" type="number" placeholder="100" />
          </>,
        )}
        {card(
          'payee',
          'Add payee',
          'Owner',
          <>
            <Field name="label" label="Label" placeholder="dataco" />
            <Field name="address" label="Payee address" placeholder="0x…" />
          </>,
        )}
        {card(
          'pay',
          'Pay',
          'Agent',
          <>
            <Field name="agent" label="From" placeholder={`ops.${rootName}`} />
            <Field name="payee" label="To" placeholder={`dataco.${rootName}`} />
            <Field name="amount" label="USDC" type="number" placeholder="25" />
          </>,
        )}
        {card(
          'fund',
          'Add test USDC',
          'Anyone',
          <Field name="amount" label="USDC" type="number" placeholder="1000" />,
        )}
      </div>
      <p aria-live="polite" className="mt-4 min-h-6 text-sm text-soft">
        {message}
      </p>
    </div>
  );
}
