import { type Address, type Hex, type PublicClient } from 'viem';

import { type Deployment, deployment } from './deployment.ts';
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
export async function readFleetNames(
  client: PublicClient,
  target: Deployment = deployment,
): Promise<string[]> {
  const logs = await client.getContractEvents({
    address: target.guard,
    abi: guardAbi,
    eventName: 'Allocated',
    fromBlock: target.guardDeployBlock,
  });

  const names = new Set([target.rootName]);
  for (const log of logs) {
    if (log.args.childName !== undefined) names.add(dnsDecode(log.args.childName));
  }
  return [...names];
}

/** The whole fleet: root first, then names in the order they were first allocated. */
export async function readFleet(
  client: PublicClient,
  target: Deployment = deployment,
): Promise<FleetMember[]> {
  const names = await readFleetNames(client, target);
  return Promise.all(
    names.map(async (name) => {
      const [address, budget] = await Promise.all([
        resolveAddress(client, name),
        readBudget(client, name, target),
      ]);
      return {
        name,
        node: nodeOf(name),
        parent: name === target.rootName ? null : parentName(name),
        address,
        budget,
      };
    }),
  );
}
