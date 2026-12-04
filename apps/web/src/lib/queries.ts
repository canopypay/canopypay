import 'server-only';

import {
  agentIdOf,
  type Deployment,
  type FleetMember,
  loadDeployment,
  type Proposal,
  readFleet,
  readPendingProposals,
  verifyIdentity,
} from '@canopypay/sdk';
import { cacheLife } from 'next/cache';
import type { Address } from 'viem';

import { type PayAttempt, readPayAttempts } from './activity';
import { client } from './chain';

/** Where a Guard lives and what it guards; null when the factory never made it. */
export async function getTarget(guard: Address): Promise<Deployment | null> {
  'use cache';
  cacheLife('hours');
  return loadDeployment(client, guard);
}

async function requireTarget(guard: Address): Promise<Deployment> {
  const target = await getTarget(guard);
  if (target === null) throw new Error(`${guard} is not a Canopy Guard`);
  return target;
}

/** Chain reads are shared between visitors for a few seconds to stay inside public RPC limits. */
export async function getFleet(guard: Address): Promise<FleetMember[]> {
  'use cache';
  cacheLife('seconds');
  return readFleet(client, await requireTarget(guard));
}

export async function getPayAttempts(guard: Address): Promise<PayAttempt[]> {
  'use cache';
  cacheLife('seconds');
  return readPayAttempts(await requireTarget(guard));
}

export async function getPendingProposals(guard: Address): Promise<Proposal[]> {
  'use cache';
  cacheLife('seconds');
  return readPendingProposals(client, await requireTarget(guard));
}

/** The ERC-8004 agent id of a name, when its link to the registry holds in both directions. */
export async function getVerifiedAgentId(name: string): Promise<string | null> {
  'use cache';
  cacheLife('minutes');
  const agentId = agentIdOf(name);
  if (agentId === null) return null;

  const check = await verifyIdentity(client, name, agentId);
  const isLinked = check.nameClaimsEntry && check.entryClaimsName && check.ownerIsController;
  return isLinked ? agentId.toString() : null;
}
