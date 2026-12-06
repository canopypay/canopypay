import { Hono } from 'hono';
import { and, asc, graphql, gte, inArray, lte } from 'ponder';
import { db } from 'ponder:api';
import schema, { log } from 'ponder:schema';
import { type Hex, hexToBigInt, isHex, numberToHex } from 'viem';

import { hasTopics, type TopicFilter } from '../topics.ts';

const PORT = process.env.PORT ?? '42069';
const app = new Hono();

app.use('/graphql', graphql({ db, schema }));

interface LogFilter {
  address?: Hex | Hex[];
  topics?: TopicFilter;
  fromBlock?: string;
  toBlock?: string;
}

const blockOf = (tag: string | undefined): bigint | null => (isHex(tag) ? hexToBigInt(tag) : null);

/**
 * Answers `eth_getLogs` for the contracts this indexer follows, in the shape a node uses.
 * Refuses until the backfill is done, so a caller never takes a partial history for the whole.
 */
app.post('/logs', async (c) => {
  const { id, method, params } = await c.req.json<{
    id: number;
    method: string;
    params: [LogFilter];
  }>();
  const fail = (message: string, status: 400 | 503): Response =>
    c.json({ jsonrpc: '2.0', id, error: { code: -32_000, message } }, status);

  const filter = params[0];
  if (method !== 'eth_getLogs' || filter.address === undefined) {
    return fail('Only eth_getLogs with an address', 400);
  }
  const ready = await fetch(`http://127.0.0.1:${PORT}/ready`);
  if (!ready.ok) return fail('Still indexing', 503);

  const addresses = [filter.address].flat().map((address) => address.toLowerCase() as Hex);
  const from = blockOf(filter.fromBlock);
  const to = blockOf(filter.toBlock);
  const rows = await db
    .select()
    .from(log)
    .where(
      and(
        inArray(log.address, addresses),
        from === null ? undefined : gte(log.blockNumber, from),
        to === null ? undefined : lte(log.blockNumber, to),
      ),
    )
    .orderBy(asc(log.blockNumber), asc(log.logIndex));

  const result = rows
    .filter((row) => hasTopics(row.topics, filter.topics))
    .map((row) => ({
      address: row.address,
      topics: row.topics,
      data: row.data,
      blockNumber: numberToHex(row.blockNumber),
      blockHash: row.blockHash,
      transactionHash: row.transactionHash,
      transactionIndex: numberToHex(row.transactionIndex),
      logIndex: numberToHex(row.logIndex),
      removed: false,
    }));
  return c.json({ jsonrpc: '2.0', id, result });
});

export default app;
