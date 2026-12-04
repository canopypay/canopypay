import 'server-only';

import { type FleetMember, readFleet } from '@canopypay/sdk';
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
