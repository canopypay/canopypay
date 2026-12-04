import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dnsDecode, dnsEncode, nodeOf, parentName } from '../src/names.ts';

test('dnsEncode matches the bytes the Guard was deployed with', () => {
  assert.equal(dnsEncode('ops.canopypay.eth'), '0x036f70730963616e6f70797061790365746800');
});

test('dnsDecode reverses dnsEncode', () => {
  const name = 'research.ops.canopypay.eth';
  assert.equal(dnsDecode(dnsEncode(name)), name);
});

test('dnsDecode rejects truncated input', () => {
  assert.throws(() => dnsDecode('0x036f7073'), /Malformed/);
});

test('parentName removes the first label', () => {
  assert.equal(parentName('research.ops.canopypay.eth'), 'ops.canopypay.eth');
  assert.throws(() => parentName('eth'), /no parent/);
});

test('nodeOf is the ENS namehash', () => {
  assert.equal(
    nodeOf('vitalik.eth'),
    '0xee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a53475835',
  );
});
