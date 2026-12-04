'use server';

import { headers } from 'next/headers';

import { attemptRobbery, type RobResult } from '@/lib/rob';

export async function robAction(_previous: RobResult | null, form: FormData): Promise<RobResult> {
  // nginx sets this header itself, so a visitor cannot choose it.
  const requestHeaders = await headers();
  const visitor = requestHeaders.get('x-forwarded-for') ?? 'unknown';
  return attemptRobbery(form.get('message'), visitor);
}
