import { refusalFromError, type SigningWallet } from '@canopypay/sdk';
import {
  createPublicClient,
  createWalletClient,
  custom,
  type EIP1193Provider,
  http,
  type PublicClient,
} from 'viem';
import { sepolia } from 'viem/chains';

/** Reads go to a public endpoint, so they do not depend on what the wallet is connected to. */
const RPC_URL = 'https://ethereum-sepolia-rpc.publicnode.com';

export interface Connection {
  client: PublicClient;
  wallet: SigningWallet;
}

/** Connects the visitor's browser wallet on Sepolia. Throws with a readable message. */
export async function connectWallet(): Promise<Connection> {
  const provider = (globalThis as { ethereum?: EIP1193Provider }).ethereum;
  if (provider === undefined) throw new Error('No browser wallet was found.');

  const transport = custom(provider);
  const connecting = createWalletClient({ chain: sepolia, transport });
  const [account] = await connecting.requestAddresses();
  if (account === undefined) throw new Error('The wallet returned no account.');
  await connecting.switchChain({ id: sepolia.id });

  return {
    client: createPublicClient({
      chain: sepolia,
      transport: http(RPC_URL, { retryCount: 6, retryDelay: 1500 }),
    }),
    wallet: createWalletClient({ account, chain: sepolia, transport }),
  };
}

/** One line a person can read for anything a wallet or the Guard throws. */
export function explain(error: unknown): string {
  const refusal = refusalFromError(error);
  if (refusal !== null) return `Refused: ${refusal.name}. ${refusal.reason}`;
  return error instanceof Error
    ? (error.message.split('\n', 1)[0] ?? error.message)
    : 'Something went wrong.';
}
