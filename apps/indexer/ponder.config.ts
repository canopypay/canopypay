import sepolia from '@canopypay/contracts/deployments/sepolia.json' with { type: 'json' };
import { factoryAbi, guardAbi } from '@canopypay/sdk';
import { createConfig, factory } from 'ponder';
import { getAbiItem, getAddress } from 'viem';

const factoryAddress = getAddress(sepolia.factory.address);

/** The demo Guard was deployed by script; every other Guard comes from the factory. */
export default createConfig({
  chains: {
    sepolia: {
      id: sepolia.chainId,
      // The first node must keep logs back to the first Guard, which pruned public nodes do
      // not. The second carries on when the first limits requests.
      rpc: [
        process.env.PONDER_RPC_URL_11155111 ?? 'https://sepolia.gateway.tenderly.co',
        'https://ethereum-sepolia-rpc.publicnode.com',
      ],
    },
  },
  contracts: {
    Factory: {
      abi: factoryAbi,
      chain: 'sepolia',
      address: factoryAddress,
      startBlock: sepolia.factory.deployBlock,
    },
    DemoGuard: {
      abi: guardAbi,
      chain: 'sepolia',
      address: getAddress(sepolia.guard),
      startBlock: sepolia.guardDeployBlock,
    },
    Guard: {
      abi: guardAbi,
      chain: 'sepolia',
      address: factory({
        address: factoryAddress,
        event: getAbiItem({ abi: factoryAbi, name: 'GuardCreated' }),
        parameter: 'guard',
      }),
      startBlock: sepolia.factory.deployBlock,
    },
  },
});
