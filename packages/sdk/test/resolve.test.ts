import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPublicClient, http } from 'viem';
import { sepolia } from 'viem/chains';

import { resolveAddress } from '../src/resolve.ts';

const client = createPublicClient({
  chain: sepolia,
  transport: http('https://rpc.test', { retryCount: 0 }),
});

test('a name that reverts resolves to null, a node that fails throws', async (t) => {
  const answers: Response[] = [
    Response.json({
      jsonrpc: '2.0',
      id: 1,
      error: { code: 3, message: 'execution reverted', data: '0x77209fe8' },
    }),
    new Response('down', { status: 503 }),
  ];
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(answers.shift()));

  assert.equal(await resolveAddress(client, 'gone.canopypay.eth'), null);
  await assert.rejects(resolveAddress(client, 'gone.canopypay.eth'));
});
