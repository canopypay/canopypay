import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPublicClient } from 'viem';
import { sepolia } from 'viem/chains';

import { sepoliaTransport } from '../src/transport.ts';

test('log queries go to the explorer node, everything else to the RPC', async (t) => {
  const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', (input: string | URL | Request, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    const { method, id } = JSON.parse(body) as { method: string; id: number };
    const url = input instanceof Request ? input.url : input;
    seen.push(`${method} ${new URL(url).hostname}`);
    const result = method === 'eth_getLogs' ? [] : '0x10';
    return Promise.resolve(Response.json({ jsonrpc: '2.0', id, result }));
  });

  const client = createPublicClient({
    chain: sepolia,
    transport: sepoliaTransport('https://rpc.test'),
  });
  await client.getLogs({ fromBlock: 1n });
  await client.getBlockNumber();

  assert.deepEqual(seen, ['eth_getLogs eth-sepolia.blockscout.com', 'eth_blockNumber rpc.test']);
});
