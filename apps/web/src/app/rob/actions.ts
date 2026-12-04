'use server';

import { attemptRobbery, type RobResult } from '@/lib/rob';

export async function robAction(_previous: RobResult | null, form: FormData): Promise<RobResult> {
  return attemptRobbery(form.get('message'));
}
