import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount } from '@/lib/format';
import { getPayAttempts } from '@/lib/queries';

import { CARD_TONES } from './name-card';

const OUTCOME_TONE = {
  paid: CARD_TONES.green,
  'awaiting approval': CARD_TONES.cream,
  refused: CARD_TONES.pink,
} as const;

export async function PayAttempts({
  guard,
  limit = Infinity,
}: Readonly<{ guard: Address; limit?: number }>) {
  const all = await getPayAttempts(guard);
  const attempts = all.slice(0, limit);
  if (attempts.length === 0) {
    return <p className="text-soft">No payment attempts yet.</p>;
  }

  return (
    <ol className="border-t border-line">
      {attempts.map((attempt, index) => {
        const tone = OUTCOME_TONE[attempt.outcome];
        return (
          <li
            key={attempt.hash}
            className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-1 border-b border-line py-5 sm:grid-cols-[auto_9rem_1fr_auto]"
          >
            <span className="text-sm text-soft tabular-nums">
              {String(all.length - index).padStart(2, '0')}
            </span>
            <span>
              <span
                className="rounded-md px-2.5 py-1 font-mono text-xs font-semibold tracking-wider uppercase"
                style={{ background: tone.background, color: tone.ink }}
              >
                {attempt.outcome === 'awaiting approval' ? 'waiting' : attempt.outcome}
              </span>
            </span>
            <div className="max-sm:col-span-2">
              <p>
                <span className="font-medium">{attempt.agentName}</span>
                <span className="text-soft"> to </span>
                <span className="font-medium">{attempt.payeeName}</span>
              </p>
              {attempt.isSwap && <p className="mt-1 text-sm text-soft">Swapped on Uniswap</p>}
              {attempt.reason !== null && (
                <p className="mt-1 text-sm text-rose-300">{attempt.reason}</p>
              )}
              <a
                className="mt-1 inline-block text-sm text-soft underline underline-offset-2"
                href={`${EXPLORER_URL}/tx/${attempt.hash}`}
                target="_blank"
                rel="noreferrer"
              >
                Block {attempt.block}
              </a>
            </div>
            <p className="font-serif text-3xl leading-none tabular-nums max-sm:col-span-2">
              {formatAmount(attempt.amount)}
              <span className="font-sans text-sm text-soft"> USDC</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
