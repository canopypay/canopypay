import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import {
  guardAbi,
  pay,
  readBudget,
  refusalFromError,
  remaining,
  type SigningWallet,
  TOKEN_DECIMALS,
} from '@canopypay/sdk';
import { formatUnits, parseEventLogs, type PublicClient } from 'viem';
import { z } from 'zod';

import { amountSchema, toBaseUnits } from './amount.ts';

function usdc(value: bigint): string {
  return formatUnits(value, TOKEN_DECIMALS);
}

/** What an agent's tools act on: its own name and the key that name resolves to. */
export interface AgentContext {
  name: string;
  client: PublicClient;
  wallet: SigningWallet;
}

/**
 * The tools an agent has. The model chooses what to ask for; the Guard decides what happens,
 * so a refusal is returned to the model as a plain result, not thrown.
 */
// The return type is inferred: it carries each tool's input schema.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- see above
export function createTools({ name, client, wallet }: AgentContext) {
  const payTool = betaZodTool({
    name: 'pay',
    description:
      'Pay an ENS name in USDC from your budget. The Guard contract decides whether the ' +
      'payment goes through, waits for approval, or is refused; the result says which.',
    inputSchema: z.object({
      payeeName: z.string().min(3).describe('ENS name to pay, for example dataco.canopypay.eth'),
      amount: amountSchema,
    }),
    run: async ({ payeeName, amount }) => {
      try {
        const hash = await pay(client, wallet, {
          agentName: name,
          payeeName,
          amount: toBaseUnits(amount),
        });
        const receipt = await client.waitForTransactionReceipt({ hash });
        const events = parseEventLogs({ abi: guardAbi, logs: receipt.logs });
        const outcome = events.some((event) => event.eventName === 'Paid')
          ? 'Paid'
          : 'Above your automatic limit: waiting for approval by the name above you';
        return `${outcome}. Transaction ${hash}`;
      } catch (error) {
        const refusal = refusalFromError(error);
        if (refusal === null) throw error;
        return `Refused by the Guard (${refusal.name}): ${refusal.reason}`;
      }
    },
  });

  const budgetTool = betaZodTool({
    name: 'check_budget',
    description: 'Read your own budget: limit, what is left this period, and your automatic limit.',
    inputSchema: z.object({}),
    run: async () => {
      const [budget, block] = await Promise.all([readBudget(client, name), client.getBlock()]);
      return JSON.stringify({
        limit: usdc(budget.limit),
        remaining: usdc(remaining(budget, block.timestamp)),
        automaticLimit: usdc(budget.autoLimit),
        periodDays: Number(budget.period) / 86_400,
      });
    },
  });

  return [payTool, budgetTool];
}
