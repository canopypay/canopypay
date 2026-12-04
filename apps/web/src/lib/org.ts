import 'server-only';

import type { Deployment } from '@canopypay/sdk';
import { notFound } from 'next/navigation';
import { isAddress } from 'viem';

import { getTarget } from './queries';

export interface OrgProps {
  params: Promise<{ guard: string }>;
}

/** The organisation a `/g/<guard>` route is about; a 404 when the factory never made it. */
export async function orgOf(params: OrgProps['params']): Promise<Deployment> {
  const { guard } = await params;
  if (!isAddress(guard)) notFound();

  const target = await getTarget(guard);
  if (target === null) notFound();
  return target;
}
