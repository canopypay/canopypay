import type { Hex } from 'viem';

/** An `eth_getLogs` topic filter: per position, any topic, one topic, or one of several. */
export type TopicFilter = readonly (Hex | readonly Hex[] | null)[];

export function hasTopics(topics: readonly Hex[], filter: TopicFilter | undefined): boolean {
  return (filter ?? []).every((wanted, position) => {
    if (wanted === null) return true;
    const topic = topics[position]?.toLowerCase();
    return [wanted].flat().some((candidate) => candidate.toLowerCase() === topic);
  });
}
