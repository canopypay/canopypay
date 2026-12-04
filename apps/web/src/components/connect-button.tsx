'use client';

import { useState } from 'react';

import { shortAddress } from '@/lib/format';
import { connect, useWallet } from '@/lib/use-wallet';
import { explain } from '@/lib/wallet';

export function ConnectButton() {
  const account = useWallet();
  const [error, setError] = useState('');

  if (account !== null) {
    return (
      <span className="rounded-md border border-line px-3 py-1.5 font-mono text-sm">
        {shortAddress(account)}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={error === '' ? undefined : error}
      onClick={() =>
        void connect().catch((error_: unknown) => {
          setError(explain(error_));
        })
      }
      className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-bg"
    >
      {error === '' ? 'Connect wallet' : 'Try again'}
    </button>
  );
}
