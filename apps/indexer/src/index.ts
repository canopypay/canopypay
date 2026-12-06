import { factoryAbi, guardAbi } from '@canopypay/sdk';
import { ponder } from 'ponder:registry';
import { log } from 'ponder:schema';
import type { Hex } from 'viem';

const namesOf = (abi: readonly { type: string; name?: string }[]): string[] =>
  abi.filter((item) => item.type === 'event').map((item) => item.name ?? '');

const sources = [
  ...namesOf(factoryAbi).map((name) => `Factory:${name}`),
  ...namesOf(guardAbi).flatMap((name) => [`DemoGuard:${name}`, `Guard:${name}`]),
];

// Every event is kept the same way, so they are registered in a loop, not one by one.
for (const source of sources) {
  ponder.on(source as 'Factory:GuardCreated', async ({ event, context }) => {
    await context.db
      .insert(log)
      .values({
        id: event.id,
        address: event.log.address,
        // Ponder pads the list to four with nulls, which its type does not say.
        topics: (event.log.topics as readonly (Hex | null)[]).filter((topic) => topic !== null),
        data: event.log.data,
        blockNumber: event.block.number,
        blockHash: event.block.hash,
        transactionHash: event.transaction.hash,
        transactionIndex: event.transaction.transactionIndex,
        logIndex: event.log.logIndex,
      })
      .onConflictDoNothing();
  });
}
