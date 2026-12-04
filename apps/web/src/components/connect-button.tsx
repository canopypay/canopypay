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
              ? 'rounded-lg border border-line px-3 py-1.5 font-mono text-sm'
              : 'rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-black'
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
