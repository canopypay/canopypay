'use client';

import {
  allowPayee,
  createName,
  fundTreasury,
  loadDeployment,
  pay,
  SCOPES,
  SKILLS,
  spawnChild,
  TOKEN_DECIMALS,
} from '@canopypay/sdk';
import { useRouter } from 'next/navigation';
import { type ReactNode, type SyntheticEvent, useState } from 'react';
import { type Address, getAddress, isAddressEqual, parseUnits } from 'viem';

import { ConnectButton } from '@/components/connect-button';
import { fieldOf } from '@/lib/form';
import { shortAddress } from '@/lib/format';
import { useWallet } from '@/lib/use-wallet';
import { confirmed, connectWallet, explain } from '@/lib/wallet';

const WEEK = 7n * 86_400n;
/** ponytail: public endpoints can serve a block or two behind; a fixed pause, retry on revert if it bites. */
const ENDPOINT_LAG_MS = 8000;
/** A name no Guard allows, offered so a visitor can watch a refusal. */
const REFUSED_EXAMPLE = 'vitalik.eth';
const INPUT = 'mt-1 w-full rounded-lg border border-line bg-transparent px-3 py-2';

type Action = 'agent' | 'payee' | 'pay' | 'fund';

const TITLES: Record<Action, string> = {
  agent: 'Add agent',
  payee: 'Add payee',
  pay: 'Pay',
  fund: 'Add test USDC',
};

export interface ActionFormProps {
  action: Action;
  guard: Address;
  /** The name a new agent or payee goes under. */
  rootName?: string;
  /** The wallet that may add names: the one `rootName` resolves to. */
  owner: Address;
  /** Names that can pay, with the address each resolves to. */
  agents: readonly { name: string; address: Address }[];
  /** Names that can be paid. */
  payees: readonly string[];
}

function amountOf(form: FormData, field: string): bigint {
  return parseUnits(fieldOf(form, field), TOKEN_DECIMALS);
}

/** Runs one action with the visitor's wallet and returns what to tell them. */
async function run(action: Action, form: FormData, props: ActionFormProps): Promise<string> {
  const { client, wallet } = await connectWallet();
  const target = await loadDeployment(client, props.guard);
  if (target === null) throw new Error('This is not a Canopy Guard.');
  const parentName = props.rootName ?? target.rootName;

  switch (action) {
    case 'agent': {
      const { name } = await spawnChild(
        client,
        wallet,
        {
          parentName,
          label: fieldOf(form, 'label'),
          childAddress: getAddress(fieldOf(form, 'address')),
          records: {
            follows: fieldOf(form, 'follows'),
            skills: form
              .getAll('skills')
              .filter((skill) => typeof skill === 'string')
              .join(','),
            scope: fieldOf(form, 'scope'),
          },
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
        {
          parentName,
          label: fieldOf(form, 'label'),
          address: getAddress(fieldOf(form, 'address')),
        },
        target,
      );
      await new Promise((resolve) => {
        setTimeout(resolve, ENDPOINT_LAG_MS);
      });
      const hash = await allowPayee(client, wallet, name, target);
      await confirmed(client, hash);
      return `${name} can now be paid.`;
    }
    case 'pay': {
      const hash = await pay(
        client,
        wallet,
        {
          agentName: fieldOf(form, 'agent'),
          payeeName: fieldOf(form, 'payee'),
          amount: amountOf(form, 'amount'),
        },
        target,
      );
      await confirmed(client, hash);
      return 'Sent. Above the automatic limit it waits for approval.';
    }
    case 'fund': {
      const hash = await fundTreasury(wallet, amountOf(form, 'amount'), target);
      await confirmed(client, hash);
      return 'Treasury topped up.';
    }
  }
}

interface FieldProps {
  name: string;
  label: string;
  defaultValue?: string;
  type?: 'text' | 'number';
}

function Field({ name, label, defaultValue, type = 'text' }: Readonly<FieldProps>) {
  return (
    <label className="block text-sm">
      {label}
      <input
        name={name}
        type={type}
        required
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        defaultValue={defaultValue}
        autoComplete="off"
        className={INPUT}
      />
    </label>
  );
}

function Choice({
  name,
  label,
  options,
}: Readonly<{ name: string; label: string; options: readonly { value: string; text: string }[] }>) {
  return (
    <label className="block text-sm">
      {label}
      <select name={name} required className={INPUT}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One thing a visitor can do to an organisation, shown only to the wallet that may do it. */
export function ActionForm(props: Readonly<ActionFormProps>) {
  const { action, owner, agents, payees } = props;
  const router = useRouter();
  const account = useWallet();
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setIsBusy(true);
    setMessage('Confirm each step in your wallet.');
    try {
      setMessage(await run(action, form, props));
      router.refresh();
    } catch (error) {
      setMessage(explain(error));
    }
    setIsBusy(false);
  }

  const mine =
    account === null ? [] : agents.filter((agent) => isAddressEqual(agent.address, account));
  let blocked: ReactNode = null;
  let fields: ReactNode = null;

  if (account === null) {
    blocked = (
      <div>
        <ConnectButton />
      </div>
    );
  } else if ((action === 'agent' || action === 'payee') && !isAddressEqual(account, owner)) {
    blocked = <p className="text-sm text-soft">Only {shortAddress(owner)} can do this.</p>;
  } else if (action === 'pay' && mine.length === 0) {
    blocked = (
      <p className="text-sm text-soft">
        {agents.length === 0
          ? 'Add an agent first.'
          : `Switch your wallet to an agent, for example ${shortAddress(agents[0]?.address ?? owner)}.`}
      </p>
    );
  } else
    switch (action) {
      case 'agent': {
        fields = (
          <>
            <Field name="label" label="Label" defaultValue="ops" />
            <Field name="address" label="Agent wallet" defaultValue={account} />
            <Field name="limit" label="Weekly limit, USDC" type="number" defaultValue="500" />
            <Field name="auto" label="Pays without asking up to" type="number" defaultValue="100" />
            <Choice
              name="scope"
              label="Buys"
              options={SCOPES.map((scope) => ({ value: scope, text: scope }))}
            />
            <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <legend className="mb-1">Can</legend>
              {Object.keys(SKILLS).map((skill) => (
                <label key={skill} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    name="skills"
                    value={skill}
                    defaultChecked={skill === 'pay'}
                  />
                  {skill}
                </label>
              ))}
            </fieldset>
            <label className="block text-sm">
              Follows strategy of
              <input
                name="follows"
                placeholder="name.eth, optional"
                autoComplete="off"
                className={INPUT}
              />
            </label>
          </>
        );

        break;
      }
      case 'payee': {
        fields = (
          <>
            <Field name="label" label="Label" defaultValue="dataco" />
            <Field name="address" label="Payee wallet" defaultValue={account} />
          </>
        );

        break;
      }
      case 'pay': {
        fields = (
          <>
            <Choice
              name="agent"
              label="From"
              options={mine.map((agent) => ({ value: agent.name, text: agent.name }))}
            />
            <Choice
              name="payee"
              label="To"
              options={[
                ...payees.map((payee) => ({ value: payee, text: payee })),
                { value: REFUSED_EXAMPLE, text: `${REFUSED_EXAMPLE}, not allowed` },
              ]}
            />
            <Field name="amount" label="USDC" type="number" defaultValue="25" />
          </>
        );

        break;
      }
      default: {
        fields = <Field name="amount" label="USDC" type="number" defaultValue="1000" />;
      }
    }

  return (
    <form
      // The account is part of the key so that prefilled wallet fields follow the wallet.
      key={account}
      onSubmit={(event) => void onSubmit(event)}
      className="flex w-full max-w-sm flex-col gap-3 self-start rounded-2xl border border-line bg-panel p-6"
    >
      <h2 className="text-2xl">{TITLES[action]}</h2>
      {blocked ?? (
        <>
          {fields}
          <button
            type="submit"
            disabled={isBusy}
            className="self-start rounded-lg bg-accent px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
          >
            {isBusy ? 'Working…' : TITLES[action]}
          </button>
        </>
      )}
      <p aria-live="polite" className="min-h-5 text-sm text-soft">
        {message}
      </p>
    </form>
  );
}
