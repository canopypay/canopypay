import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toBaseUnits } from '../src/amount.ts';

test('toBaseUnits converts decimal USDC to six-decimal base units', () => {
  assert.equal(toBaseUnits('25'), 25_000_000n);
  assert.equal(toBaseUnits('12.5'), 12_500_000n);
  assert.equal(toBaseUnits('0.000001'), 1n);
});

test('toBaseUnits rejects anything that is not a plain positive decimal', () => {
  for (const bad of ['-5', '1e9', '1.0000001', '25 USDC', '', '0x10']) {
    assert.throws(() => toBaseUnits(bad), Error, bad);
  }
});
