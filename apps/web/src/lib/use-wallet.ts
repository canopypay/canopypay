'use client';

import { useSyncExternalStore } from 'react';
import { type Address, type EIP1193Provider, getAddress } from 'viem';

import { connectWallet } from './wallet';

/** The connected account, shared by every component on the page. */
const state: { account: Address | null; isWatching: boolean } = {
  account: null,
  isWatching: false,
};
const listeners = new Set<() => void>();

function setAccount(next: readonly string[]): void {
  const [first] = next;
  state.account = first === undefined ? null : getAddress(first);
  for (const listener of listeners) listener();
}

/** Picks up an account the wallet already shares with this site, and follows changes. */
function watch(): void {
  const provider = (globalThis as { ethereum?: EIP1193Provider }).ethereum;
  if (provider === undefined || state.isWatching) return;
  state.isWatching = true;
  provider.on('accountsChanged', setAccount);
  void provider
    .request({ method: 'eth_accounts' })
    .then(setAccount)
    .catch(() => {
      // A wallet that refuses to answer is the same as no wallet connected.
    });
}

function subscribe(listener: () => void): () => void {
  watch();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function connect(): Promise<void> {
  const { wallet } = await connectWallet();
  setAccount([wallet.account.address]);
}

export function useWallet(): Address | null {
  return useSyncExternalStore(
    subscribe,
    () => state.account,
    () => null,
  );
}
