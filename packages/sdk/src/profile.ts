import type { PublicClient } from 'viem';

import { resolveText } from './resolve.ts';

/** What an agent may do, as written in its `skills` text record, and the tools each one unlocks. */
export const SKILLS = {
  pay: ['pay'],
  swap: ['pay_with_swap'],
  spawn: ['spawn_agent'],
  approve: ['list_proposals', 'decide_proposal'],
} as const;
export type Skill = keyof typeof SKILLS;

/** What an agent buys, as written in its `scope` text record. */
export const SCOPES = [
  'data',
  'compute',
  'storage',
  'software',
  'apis',
  'research',
  'marketing',
  'services',
] as const;
export type Scope = (typeof SCOPES)[number];

export interface Profile {
  /** Null when the name has no `skills` record, which means no restriction. */
  skills: Skill[] | null;
  scope: Scope | null;
  /** The name whose published strategy this agent follows, and that strategy's text. */
  strategy: { author: string; text: string } | null;
}

/** Longest strategy an agent will read. */
const STRATEGY_LIMIT = 500;

/**
 * Reads the profile the owner wrote on a name. Values outside the lists above are dropped.
 * A `follows` record names another ENS name; that name's `strategy` record is the strategy.
 */
export async function readProfile(client: PublicClient, name: string): Promise<Profile> {
  const [skills, scope, author] = await Promise.all([
    resolveText(client, name, 'skills'),
    resolveText(client, name, 'scope'),
    resolveText(client, name, 'follows'),
  ]);
  const text = author === null ? null : await resolveText(client, author, 'strategy');
  return {
    strategy:
      author === null || text === null ? null : { author, text: text.slice(0, STRATEGY_LIMIT) },
    skills:
      skills === null
        ? null
        : skills
            .split(',')
            .map((skill) => skill.trim())
            .filter((skill): skill is Skill => Object.hasOwn(SKILLS, skill)),
    scope: SCOPES.find((known) => known === scope) ?? null,
  };
}
