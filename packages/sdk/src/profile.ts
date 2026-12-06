import type { PublicClient } from 'viem';

import { resolveText } from './resolve.ts';

/** What an agent may do, as written in its `skills` text record, and the tool each one unlocks. */
export const SKILLS = { pay: 'pay', swap: 'pay_with_swap', spawn: 'spawn_agent' } as const;
export type Skill = keyof typeof SKILLS;

/** What an agent buys, as written in its `scope` text record. */
export const SCOPES = ['data', 'compute', 'software', 'services'] as const;
export type Scope = (typeof SCOPES)[number];

export interface Profile {
  /** Null when the name has no `skills` record, which means no restriction. */
  skills: Skill[] | null;
  scope: Scope | null;
}

/** Reads the profile the owner wrote on a name. Values outside the lists above are dropped. */
export async function readProfile(client: PublicClient, name: string): Promise<Profile> {
  const [skills, scope] = await Promise.all([
    resolveText(client, name, 'skills'),
    resolveText(client, name, 'scope'),
  ]);
  return {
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
