'use client';

import { ConnectKitButton } from 'connectkit';

import { shortAddress } from '@/lib/format';

/** Opens the ConnectKit dialog; shows the account once connected. */
export function ConnectButton() {
  return (
    <ConnectKitButton.Custom>
      {({ isConnected, show, address, ensName }) => (
        <button
          type="button"
          onClick={show}
          className={
            isConnected
              ? 'rounded-md border border-line px-3 py-1.5 font-mono text-sm'
              : 'rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-bg'
          }
        >
          {isConnected && address !== undefined
            ? (ensName ?? shortAddress(address))
            : 'Connect wallet'}
        </button>
      )}
    </ConnectKitButton.Custom>
  );
}
