'use client';

import type { Address } from 'viem';
import { useAccount } from 'wagmi';

/** The connected account, or null. */
export function useWallet(): Address | null {
  return useAccount().address ?? null;
}
