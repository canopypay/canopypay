import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount } from '@/lib/format';
import { getPayAttempts } from '@/lib/queries';

const OUTCOME_STYLE = {
  paid: 'bg-emerald-100 text-emerald-900',
  'awaiting approval': 'bg-amber-100 text-amber-900',
  refused: 'bg-red-100 text-red-900',
} as const;

export async function PayAttempts() {
  const attempts = await getPayAttempts();
  if (attempts.length === 0) {
    return <p className="py-4 text-soft">No payment attempts yet.</p>;
  }

  return (
    <ul className="divide-y divide-line">
      {attempts.map((attempt) => (
        <li key={attempt.hash} className="py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${OUTCOME_STYLE[attempt.outcome]}`}
            >
              {attempt.outcome}
            </span>
            <span>
              <span className="font-medium">{attempt.agentName}</span> to{' '}
              <span className="font-medium">{attempt.payeeName}</span>,{' '}
              {formatAmount(attempt.amount)} USDC
              {attempt.isSwap && ', swapped on Uniswap to the token the payee prefers'}
            </span>
          </div>
          {attempt.reason !== null && (
            <p className="mt-1 text-sm text-rose-300">{attempt.reason}</p>
          )}
          <a
            className="mt-1 inline-block text-sm text-soft underline"
            href={`${EXPLORER_URL}/tx/${attempt.hash}`}
            target="_blank"
            rel="noreferrer"
          >
            View transaction in block {attempt.block}
          </a>
        </li>
      ))}
    </ul>
  );
}
