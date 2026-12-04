import { type Address, type Hex, type PublicClient } from 'viem';

import { deployment } from './deployment.ts';
import { guardAbi } from './generated/guard-abi.ts';
import { type Budget, readBudget } from './guard.ts';
import { dnsDecode, nodeOf, parentName } from './names.ts';
import { resolveAddress } from './resolve.ts';

/** One name in the fleet with what the Guard and ENS currently say about it. */
export interface FleetMember {
  name: string;
  node: Hex;
  /** Null for the root. */
  parent: string | null;
  /** The address the name resolves to now; null means it no longer resolves. */
  address: Address | null;
  budget: Budget;
}

/** Every name that has ever been given a budget, found from the Guard's own events. */
export async function readFleetNames(client: PublicClient): Promise<string[]> {
  const logs = await client.getContractEvents({
    address: deployment.guard,
    abi: guardAbi,
    eventName: 'Allocated',
    fromBlock: deployment.guardDeployBlock,
  });

  const names = new Set([deployment.rootName]);
  for (const log of logs) {
    if (log.args.childName !== undefined) names.add(dnsDecode(log.args.childName));
  }
  return [...names];
}

/** The whole fleet: root first, then names in the order they were first allocated. */
export async function readFleet(client: PublicClient): Promise<FleetMember[]> {
  const names = await readFleetNames(client);
  return Promise.all(
    names.map(async (name) => {
      const [address, budget] = await Promise.all([
        resolveAddress(client, name),
        readBudget(client, name),
      ]);
      return {
        name,
        node: nodeOf(name),
        parent: name === deployment.rootName ? null : parentName(name),
        address,
        budget,
      };
    }),
  );
}
