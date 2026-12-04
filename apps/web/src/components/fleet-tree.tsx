import type { FleetMember } from '@canopypay/sdk';
import type { Address } from 'viem';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

import { CARD_TONES, type CardTone, NameCard } from './name-card';

const TONE_BY_DEPTH: readonly CardTone[] = ['blue', 'pink', 'lilac'];
const ROLE_BY_DEPTH = ['Root', 'Agent', 'Agent of an agent'] as const;

async function MemberCard({
  member,
  rootDepth,
}: Readonly<{ member: FleetMember; rootDepth: number }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const depth = Math.min(member.name.split('.').length - rootDepth, TONE_BY_DEPTH.length - 1);
  const tone = TONE_BY_DEPTH[depth] ?? 'blue';
  const { ink } = CARD_TONES[tone];
  const percent = limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit));
  const label = `${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`;

  return (
    <li>
      <NameCard
        tone={tone}
        kicker={ROLE_BY_DEPTH[depth] ?? 'Agent'}
        title={member.name.split('.', 1)[0] ?? member.name}
        bubble={member.name}
      >
        <div className="mt-auto pt-8">
          <div className="flex items-end justify-between gap-3">
            <p className="text-3xl leading-none font-semibold tabular-nums">
              {formatAmount(spent)}
              <span className="text-base font-normal text-black/60">
                {' '}
                / {formatAmount(limit)} USDC
              </span>
            </p>
            <span
              className="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
              style={{ background: 'rgb(255 255 255 / 0.6)', color: ink }}
            >
              {percent}%
            </span>
          </div>
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/10"
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={Number(limit)}
            aria-valuenow={Number(spent)}
          >
            <div
              className="h-full rounded-full"
              style={{
                background: ink,
                width: `${percent}%`,
              }}
            />
          </div>
          <dl className="mt-5 space-y-1.5 border-t border-black/10 pt-4 text-sm [&_dt]:text-black/60">
            {member.parent !== null && (
              <div className="flex justify-between gap-3">
                <dt>Automatic</dt>
                <dd className="tabular-nums">up to {formatAmount(autoLimit)} USDC</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt>Address</dt>
              <dd className="font-mono">
                {member.address === null ? (
                  <span className="font-sans font-medium text-red-800">cut off</span>
                ) : (
                  <a
                    href={`${EXPLORER_URL}/address/${member.address}`}
                    className="underline underline-offset-2"
                    aria-label={`${member.name} resolves to ${member.address}, view on the explorer`}
                  >
                    {shortAddress(member.address)}
                  </a>
                )}
              </dd>
            </div>
            {agentId !== null && (
              <div className="flex justify-between gap-3">
                <dt>ERC-8004</dt>
                <dd className="flex items-center gap-1.5">
                  agent {agentId}, verified
                  <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                </dd>
              </div>
            )}
          </dl>
        </div>
      </NameCard>
    </li>
  );
}

export async function FleetTree({ guard }: Readonly<{ guard: Address }>) {
  const fleet = await getFleet(guard);
  const root = fleet.find((member) => member.parent === null);
  const rootDepth = root?.name.split('.').length ?? 2;
  // Sorting by reversed labels puts every name directly after its parent.
  const ordered = fleet.toSorted((a, b) =>
    a.name
      .split('.')
      .toReversed()
      .join('.')
      .localeCompare(b.name.split('.').toReversed().join('.')),
  );

  return (
    <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {ordered.map((member) => (
        <MemberCard key={member.node} member={member} rootDepth={rootDepth} />
      ))}
    </ul>
  );
}
