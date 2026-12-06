import 'server-only';

import {
  agentIdOf,
  type Deployment,
  type FleetMember,
  guardAbi,
  loadDeployment,
  type Profile,
  type Proposal,
  readFleet,
  readPayees,
  readPendingProposals,
  readProfile,
  verifyIdentity,
} from '@canopypay/sdk';
import { cacheLife } from 'next/cache';
import { type Address, erc20Abi } from 'viem';

import { type PayAttempt, readPayAttempts } from './activity';
import { client } from './chain';

/** Throws when the factory never made `guard`, so that a miss is never cached. */
async function loadTarget(guard: Address): Promise<Deployment> {
  'use cache';
  cacheLife('hours');
  const target = await loadDeployment(client, guard);
  if (target === null) throw new Error(`${guard} is not a Canopy Guard`);
  return target;
}

/** Where a Guard lives and what it guards; null when the factory never made it. */
export async function getTarget(guard: Address): Promise<Deployment | null> {
  try {
    return await loadTarget(guard);
  } catch {
    // Asked again uncached, so that a failed read throws instead of looking like a miss.
    return loadDeployment(client, guard);
  }
}

async function requireTarget(guard: Address): Promise<Deployment> {
  return loadTarget(guard);
}

/** Chain reads are shared between visitors for a few seconds to stay inside public RPC limits. */
export async function getFleet(guard: Address): Promise<FleetMember[]> {
  'use cache';
  cacheLife('seconds');
  const fleet = await readFleet(client, await requireTarget(guard));
  const now = BigInt(Math.floor(Date.now() / 1000));
  // The Guard resets `spent` only on the next charge, so a period that ended shows as unspent.
  return fleet.map((member) =>
    now < member.budget.periodStart + member.budget.period
      ? member
      : { ...member, budget: { ...member.budget, spent: 0n } },
  );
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

/** What the owner wrote on a name: its skills and scope. */
export async function getProfile(name: string): Promise<Profile> {
  'use cache';
  cacheLife('minutes');
  return readProfile(client, name);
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

export async function getPayees(guard: Address): Promise<{ name: string; address: Address }[]> {
  'use cache';
  cacheLife('seconds');
  return readPayees(client, await requireTarget(guard));
}

export async function getOwner(guard: Address): Promise<Address> {
  'use cache';
  cacheLife('minutes');
  return client.readContract({ address: guard, abi: guardAbi, functionName: 'owner' });
}

/** Test USDC the Guard holds. */
export async function getTreasury(guard: Address): Promise<bigint> {
  'use cache';
  cacheLife('seconds');
  const target = await requireTarget(guard);
  return client.readContract({
    address: target.token,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [guard],
  });
}
