import { refusalFromError, type SigningWallet } from '@canopypay/sdk';
import type { Hash, PublicClient } from 'viem';
import { getAccount, getPublicClient, getWalletClient, switchChain } from 'wagmi/actions';
import { sepolia } from 'wagmi/chains';

import { wagmiConfig } from './wagmi';

export interface Connection {
  client: PublicClient;
  wallet: SigningWallet;
}

/** The connected wallet on Sepolia, ready to sign. Throws with a readable message. */
export async function connectWallet(): Promise<Connection> {
  const account = getAccount(wagmiConfig);
  if (!account.isConnected) throw new Error('Connect your wallet first.');
  if (account.chainId !== sepolia.id) await switchChain(wagmiConfig, { chainId: sepolia.id });

  const client = getPublicClient(wagmiConfig, { chainId: sepolia.id });
  if (client === undefined) throw new Error('Sepolia is not configured.');
  return { client, wallet: await getWalletClient(wagmiConfig, { chainId: sepolia.id }) };
}

/** Waits for two confirmations. A reverted transaction also has a receipt, so it throws. */
export async function confirmed(client: PublicClient, hash: Hash): Promise<void> {
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: 2 });
  if (receipt.status === 'reverted') throw new Error('Transaction failed.');
}

/** One line a person can read for anything a wallet or the Guard throws. */
export function explain(error: unknown): string {
  const refusal = refusalFromError(error);
  if (refusal !== null) return `Refused: ${refusal.name}. ${refusal.reason}`;
  return error instanceof Error
    ? (error.message.split('\n', 1)[0] ?? error.message)
    : 'Something went wrong.';
}
