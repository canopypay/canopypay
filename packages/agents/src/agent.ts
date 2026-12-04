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

/** Runs one task to completion and returns the agent's closing report. */
export async function runAgent(context: AgentContext, task: string): Promise<string> {
  const anthropic = new Anthropic();
  const message = await anthropic.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16_000,
    max_iterations: MAX_ITERATIONS,
    // If the model declines a request, the API reruns it on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: systemPrompt(context.name),
    tools: createTools(context),
    messages: [{ role: 'user', content: task }],
  });

  return message.stop_reason === 'refusal'
    ? 'The model declined this task.'
    : message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n');
}
