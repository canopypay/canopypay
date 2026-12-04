import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Budget, remaining } from '../src/guard.ts';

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
