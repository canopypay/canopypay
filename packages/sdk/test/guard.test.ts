import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type PublicClient } from 'viem';

import { type Budget, confirm, remaining } from '../src/guard.ts';

const budget: Budget = {
  limit: 500n,
  spent: 120n,
  autoLimit: 100n,
  period: 604_800n,
  periodStart: 1000n,
  exists: true,
};

test('remaining subtracts what was spent in the current period', () => {
  assert.equal(remaining(budget, 2000n), 380n);
});

test('remaining is the full limit once the period has elapsed', () => {
  assert.equal(remaining(budget, 1000n + 604_800n), 500n);
});

test('remaining never goes below zero when the limit was lowered', () => {
  assert.equal(remaining({ ...budget, limit: 100n }, 2000n), 0n);
});

function clientWith(status: string): PublicClient {
  return {
    waitForTransactionReceipt: () => Promise.resolve({ status }),
  } as unknown as PublicClient;
}

test('confirm throws for a reverted transaction and returns a successful receipt', async () => {
  await assert.rejects(confirm(clientWith('reverted'), '0xab'), /0xab reverted/);
  const receipt = await confirm(clientWith('success'), '0xab');
  assert.equal(receipt.status, 'success');
});
