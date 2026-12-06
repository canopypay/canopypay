import { index, onchainTable } from 'ponder';

/** One log exactly as a node returns it, so it can be served back in the same shape. */
export const log = onchainTable(
  'log',
  (t) => ({
    id: t.text().primaryKey(),
    address: t.hex().notNull(),
    topics: t.hex().array().notNull(),
    data: t.hex().notNull(),
    blockNumber: t.bigint().notNull(),
    blockHash: t.hex().notNull(),
    transactionHash: t.hex().notNull(),
    transactionIndex: t.integer().notNull(),
    logIndex: t.integer().notNull(),
  }),
  (table) => ({ byAddress: index().on(table.address, table.blockNumber) }),
);
