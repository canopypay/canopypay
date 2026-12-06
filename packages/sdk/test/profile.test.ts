import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encodeAbiParameters, type PublicClient } from 'viem';

import { readProfile } from '../src/profile.ts';

/** A client whose universal resolver answers every text query with the given records. */
function clientWith(records: Record<string, string>): PublicClient {
  let asked = 0;
  const keys = ['skills', 'scope'];
  return {
    readContract: () => {
      const value = records[keys[asked] ?? ''] ?? '';
      asked += 1;
      return Promise.resolve([encodeAbiParameters([{ type: 'string' }], [value]), '0x']);
    },
  } as unknown as PublicClient;
}

void test('keeps known skills and scope, drops the rest', async () => {
  const profile = await readProfile(
    clientWith({ skills: 'pay, swap, hack', scope: 'data' }),
    'ops.acme.eth',
  );
  assert.deepEqual(profile, { skills: ['pay', 'swap'], scope: 'data' });
});

void test('no skills record means no restriction', async () => {
  const profile = await readProfile(clientWith({ scope: 'weapons' }), 'ops.acme.eth');
  assert.deepEqual(profile, { skills: null, scope: null });
});
