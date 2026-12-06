import {
  confirm,
  decideProposal,
  dnsDecode,
  guardAbi,
  pay,
  payWithSwap,
  readBudget,
  readPendingProposals,
  refusalFromError,
  remaining,
  type SigningWallet,
  spawnChild,
  TOKEN_DECIMALS,
} from '@canopypay/sdk';
import { type Address, formatUnits, parseEventLogs, type PublicClient } from 'viem';
import { z } from 'zod';

import { amountSchema, toBaseUnits } from './amount.ts';

/** Price movement tolerated between the quote and the swap: 1%. */
const SLIPPAGE_BPS = 100n;
const WEEK_SECONDS = 604_800n;

function usdc(value: bigint): string {
  return formatUnits(value, TOKEN_DECIMALS);
}

/** What an agent's tools act on: its own name and the key that name resolves to. */
export interface AgentContext {
  name: string;
  client: PublicClient;
  wallet: SigningWallet;
  /** Address of the helper this agent may delegate to. Without it the agent cannot spawn. */
  childAddress?: Address;
  /** Called after every tool call with what was asked and what came back. */
  onStep?: (step: { tool: string; input: unknown; result: string }) => void;
}

/** A tool as the model sees it, with input checking built in. */
export interface AgentTool {
  name: string;
  description: string;
  /** JSON Schema of the input, sent to the model. */
  parameters: unknown;
  /** Validates what the model sent, then runs the tool. A bad input is a result, not a throw. */
  call: (rawInput: unknown) => Promise<string>;
}

function defineTool<Schema extends z.ZodType>(tool: {
  name: string;
  description: string;
  inputSchema: Schema;
  run: (input: z.infer<Schema>) => Promise<string>;
}): AgentTool {
  return {
    name: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(tool.inputSchema),
    call: async (rawInput) => {
      const parsed = tool.inputSchema.safeParse(rawInput);
      return parsed.success
        ? tool.run(parsed.data)
        : `Invalid input: ${z.prettifyError(parsed.error)}`;
    },
  };
}

/**
 * The tools an agent has. The model chooses what to ask for; the Guard decides what happens,
 * so a refusal is returned to the model as a plain result, not thrown.
 */
export function createTools({
  name,
  client,
  wallet,
  childAddress,
  onStep,
}: AgentContext): AgentTool[] {
  /** Wraps a tool body so every call is recorded, whatever its outcome. */
  const recorded =
    <Input>(tool: string, body: (input: Input) => Promise<string>) =>
    async (input: Input): Promise<string> => {
      const result = await body(input);
      onStep?.({ tool, input, result });
      return result;
    };

  const payTool = defineTool({
    name: 'pay',
    description:
      'Pay an ENS name in USDC from your budget. The Guard contract decides whether the ' +
      'payment goes through, waits for approval, or is refused; the result says which.',
    inputSchema: z.object({
      payeeName: z.string().min(3).describe('ENS name to pay, for example dataco.canopypay.eth'),
      amount: amountSchema,
    }),
    run: recorded('pay', async ({ payeeName, amount }) => {
      try {
        const hash = await pay(client, wallet, {
          agentName: name,
          payeeName,
          amount: toBaseUnits(amount),
        });
        const receipt = await confirm(client, hash);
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
    }),
  });

  const swapTool = defineTool({
    name: 'pay_with_swap',
    description:
      'Pay an ENS name that wants a different token than the treasury holds. The Guard swaps ' +
      'USDC on Uniswap and the payee receives its preferred token. Your budget is charged the ' +
      'USDC amount. Only for amounts within your automatic limit.',
    inputSchema: z.object({
      payeeName: z.string().min(3).describe('ENS name to pay'),
      amount: amountSchema,
    }),
    run: recorded('pay_with_swap', async ({ payeeName, amount }) => {
      try {
        const swap = await payWithSwap(client, wallet, {
          agentName: name,
          payeeName,
          amountIn: toBaseUnits(amount),
          slippageBps: SLIPPAGE_BPS,
        });
        await confirm(client, swap.hash);
        return `Paid with a swap. The payee received at least ${swap.minOut} base units of token ${swap.tokenOut}. Transaction ${swap.hash}`;
      } catch (error) {
        const refusal = refusalFromError(error);
        if (refusal === null) throw error;
        return `Refused by the Guard (${refusal.name}): ${refusal.reason}`;
      }
    }),
  });

  const budgetTool = defineTool({
    name: 'check_budget',
    description: 'Read your own budget: limit, what is left this period, and your automatic limit.',
    inputSchema: z.object({}),
    run: recorded('check_budget', async () => {
      const [budget, block] = await Promise.all([readBudget(client, name), client.getBlock()]);
      return JSON.stringify({
        limit: usdc(budget.limit),
        remaining: usdc(remaining(budget, block.timestamp)),
        automaticLimit: usdc(budget.autoLimit),
        periodDays: Number(budget.period) / 86_400,
      });
    }),
  });

  const listProposalsTool = defineTool({
    name: 'list_proposals',
    description: 'List payments from names below yours that wait for a decision.',
    inputSchema: z.object({}),
    run: recorded('list_proposals', async () => {
      const pending = await readPendingProposals(client);
      return JSON.stringify(
        pending
          .map((proposal) => ({
            id: proposal.id.toString(),
            agent: dnsDecode(proposal.agentName),
            payee: dnsDecode(proposal.payeeName),
            amount: usdc(proposal.amount),
          }))
          .filter((proposal) => proposal.agent.endsWith(`.${name}`)),
      );
    }),
  });

  const decideTool = defineTool({
    name: 'decide_proposal',
    description:
      'Approve or reject a waiting payment from a name below yours. The Guard lets you approve ' +
      'only amounts within your own automatic limit.',
    inputSchema: z.object({
      id: z.string().regex(/^\d+$/, 'A proposal id from list_proposals'),
      decision: z.enum(['approve', 'reject']),
    }),
    run: recorded('decide_proposal', async ({ id, decision }) => {
      try {
        const hash = await decideProposal(client, wallet, BigInt(id), decision);
        await confirm(client, hash);
        return `Proposal ${id}: ${decision}. Transaction ${hash}`;
      } catch (error) {
        const refusal = refusalFromError(error);
        if (refusal === null) throw error;
        return `Refused by the Guard (${refusal.name}): ${refusal.reason}`;
      }
    }),
  });

  const tools = [payTool, budgetTool, swapTool, listProposalsTool, decideTool];
  if (childAddress === undefined) return tools;

  const spawnTool = defineTool({
    name: 'spawn_agent',
    description:
      'Create a helper agent as a name directly below your own and give it a weekly budget ' +
      'carved from yours. It can never spend more than you allow, and never more than you can.',
    inputSchema: z.object({
      label: z
        .string()
        .regex(/^[a-z0-9-]{1,32}$/, 'Lowercase letters, digits and hyphens only')
        .describe('First label of the new name, for example "research"'),
      weeklyLimit: amountSchema,
      automaticLimit: amountSchema,
    }),
    run: recorded('spawn_agent', async ({ label, weeklyLimit, automaticLimit }) => {
      try {
        const spawned = await spawnChild(client, wallet, {
          parentName: name,
          label,
          childAddress,
          limit: toBaseUnits(weeklyLimit),
          period: WEEK_SECONDS,
          autoLimit: toBaseUnits(automaticLimit),
        });
        return `Created ${spawned.name} with ${weeklyLimit} USDC per week.`;
      } catch (error) {
        const refusal = refusalFromError(error);
        if (refusal === null) throw error;
        return `Refused by the Guard (${refusal.name}): ${refusal.reason}`;
      }
    }),
  });

  return [...tools, spawnTool];
}
