import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPublicClient } from 'viem';
import { sepolia } from 'viem/chains';

import { sepoliaTransport } from '../src/transport.ts';

test('a log query the node refuses is answered by the explorer node', async (t) => {
  const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', (input: string | URL | Request, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    const { method, id } = JSON.parse(body) as { method: string; id: number };
    const host = new URL(input instanceof Request ? input.url : input).hostname;
    seen.push(`${method} ${host}`);

    const isPruned = method === 'eth_getLogs' && host === 'rpc.test';
    const answer = isPruned
      ? { error: { code: 4444, message: 'pruned history unavailable' } }
      : { result: method === 'eth_getLogs' ? [] : '0x10' };
    return Promise.resolve(Response.json({ jsonrpc: '2.0', id, ...answer }));
  });

  const client = createPublicClient({
    chain: sepolia,
    transport: sepoliaTransport('https://rpc.test'),
  });
  await client.getLogs({ fromBlock: 1n });
  await client.getBlockNumber();

  assert.deepEqual(seen, [
    'eth_getLogs rpc.test',
    'eth_getLogs eth-sepolia.blockscout.com',
    'eth_blockNumber rpc.test',
  ]);
});
