import sepolia from '@canopypay/contracts/deployments/sepolia.json' with { type: 'json' };
import { type Address, getAddress } from 'viem';

/** Where Canopy lives on Ethereum Sepolia. */
export interface Deployment {
  chainId: number;
  guard: Address;
  guardDeployBlock: bigint;
  token: Address;
  universalResolver: Address;
  rootName: string;
  /** The registry that holds the names directly below the root. */
  rootRegistry: Address;
}

const rootName = 'canopypay.eth';

export const deployment: Deployment = {
  chainId: sepolia.chainId,
  guard: getAddress(sepolia.guard),
  guardDeployBlock: BigInt(sepolia.guardDeployBlock),
  token: getAddress(sepolia.token),
  universalResolver: getAddress(sepolia.universalResolver),
  rootName,
  rootRegistry: getAddress(sepolia.names[rootName].registry),
};

/** Decimals of the treasury token (test USDC). */
export const TOKEN_DECIMALS = 6;
