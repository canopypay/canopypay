import Anthropic from '@anthropic-ai/sdk';

import { type AgentContext, createTools } from './tools.ts';

const MODEL = 'claude-opus-5-5';
// ponytail: fixed cap on tool rounds; a task that needs more is a task to split.
const MAX_ITERATIONS = 8;

function systemPrompt(name: string): string {
  return [
    `You are ${name}, an agent that buys things for its organisation.`,
    'You hold no money. Every payment is a request to the Guard contract, which checks your',
    'budget and the list of names you may pay. You pay ENS names, never raw addresses.',
    'When a payment is refused, report the reason as given and do not retry it another way.',
    'Finish with one or two sentences saying what you paid, to whom, and what happened.',
  ].join(' ');
}

/** How an agent behaves. The default is a careful buyer. */
export interface AgentOptions {
  /** Replaces the default instructions. */
  system?: string;
  maxIterations?: number;
}

/** One tool call the agent made and what came back. */
export interface AgentStep {
  tool: string;
  input: unknown;
  result: string;
}

export interface AgentRun {
  /** The agent's closing words. */
  report: string;
  steps: AgentStep[];
}

/** Runs one task to completion and returns what the agent did and its closing report. */
export async function runAgent(
  context: AgentContext,
  task: string,
  options: AgentOptions = {},
): Promise<AgentRun> {
  const steps: AgentStep[] = [];
  const anthropic = new Anthropic();
  const message = await anthropic.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16_000,
    max_iterations: options.maxIterations ?? MAX_ITERATIONS,
    // If the model declines a request, the API reruns it on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: options.system ?? systemPrompt(context.name),
    tools: createTools({
      ...context,
      onStep: (step) => {
        steps.push(step);
      },
    }),
    messages: [{ role: 'user', content: task }],
  });

  const report =
    message.stop_reason === 'refusal'
      ? 'The model declined this task.'
      : message.content
          .filter((block) => block.type === 'text')
          .map((block) => block.text)
          .join('\n');
  return { report, steps };
}

export type { AgentContext } from './tools.ts';
