import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPublicClient } from 'viem';
import { sepolia } from 'viem/chains';

import { sepoliaTransport } from '../src/transport.ts';

test('logs come from the indexer, then two nodes, then the explorer node', async (t) => {
  const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', (input: string | URL | Request, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : '{}';
    const { method, id } = JSON.parse(body) as { method: string; id: number };
    const host = new URL(input instanceof Request ? input.url : input).hostname;
    seen.push(`${method} ${host}`);

    const isRefused = method === 'eth_getLogs' && host !== 'eth-sepolia.blockscout.com';
    const answer = isRefused
      ? { error: { code: 4444, message: 'pruned history unavailable' } }
      : { result: method === 'eth_getLogs' ? [] : '0x10' };
    return Promise.resolve(Response.json({ jsonrpc: '2.0', id, ...answer }));
  });

  const client = createPublicClient({
    chain: sepolia,
    transport: sepoliaTransport('https://rpc.test', 'https://indexer.test/logs'),
  });
  await client.getLogs({ fromBlock: 1n });
  await client.getBlockNumber();

  // A node that fails outright hands other calls to the backup node.
  t.mock.method(globalThis, 'fetch', (input: string | URL | Request, init?: RequestInit) => {
    const { method, id } = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
      method: string;
      id: number;
    };
    const host = new URL(input instanceof Request ? input.url : input).hostname;
    seen.push(`${method} ${host}`);
    return Promise.resolve(
      host === 'rpc.test'
        ? new Response('down', { status: 503 })
        : Response.json({ jsonrpc: '2.0', id, result: '0x10' }),
    );
  });
  await client.getBlockNumber({ cacheTime: 0 });
  assert.equal(seen.at(-1), 'eth_blockNumber sepolia.gateway.tenderly.co');
  seen.splice(5);

  assert.deepEqual(seen, [
    'eth_getLogs indexer.test',
    'eth_getLogs rpc.test',
    'eth_getLogs sepolia.gateway.tenderly.co',
    'eth_getLogs eth-sepolia.blockscout.com',
    'eth_blockNumber rpc.test',
  ]);
});
