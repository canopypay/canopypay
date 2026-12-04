import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encodeErrorResult } from 'viem';

import { decodeRefusal } from '../src/errors.ts';
import { guardAbi } from '../src/generated/guard-abi.ts';
import { nodeOf } from '../src/names.ts';

test('decodeRefusal names the Guard error and explains it', () => {
  const node = nodeOf('vitalik.eth');
  const data = encodeErrorResult({ abi: guardAbi, errorName: 'PayeeNotAllowed', args: [node] });

  const refusal = decodeRefusal(data);

  assert.ok(refusal);
  assert.equal(refusal.name, 'PayeeNotAllowed');
  assert.deepEqual(refusal.args, [node]);
  assert.match(refusal.reason, /allow list/);
});

test('decodeRefusal returns null for data that is not a Guard error', () => {
  assert.equal(decodeRefusal('0xdeadbeef'), null);
});
