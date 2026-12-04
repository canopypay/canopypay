import 'server-only';

import {
  agentIdOf,
  type FleetMember,
  type Proposal,
  readFleet,
  readPendingProposals,
  verifyIdentity,
} from '@canopypay/sdk';
import { cacheLife } from 'next/cache';

import { type PayAttempt, readPayAttempts } from './activity';
import { client } from './chain';

/** Chain reads are shared between visitors for a few seconds to stay inside public RPC limits. */
export async function getFleet(): Promise<FleetMember[]> {
  'use cache';
  cacheLife('seconds');
  return readFleet(client);
}

export async function getPayAttempts(): Promise<PayAttempt[]> {
  'use cache';
  cacheLife('seconds');
  return readPayAttempts();
}

export async function getPendingProposals(): Promise<Proposal[]> {
  'use cache';
  cacheLife('seconds');
  return readPendingProposals(client);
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
