import { deployment, type FleetMember } from '@canopypay/sdk';

import { EXPLORER_URL } from '@/lib/chain';
import { formatAmount, shortAddress } from '@/lib/format';
import { getFleet, getVerifiedAgentId } from '@/lib/queries';

import { CARD_TONES, type CardTone, NameCard } from './name-card';

const TONE_BY_DEPTH: readonly CardTone[] = ['blue', 'pink', 'lilac'];
const ROLE_BY_DEPTH = ['Root', 'Agent', 'Agent of an agent'] as const;

function depthOf(name: string): number {
  return name.split('.').length - deployment.rootName.split('.').length;
}

async function MemberCard({ member }: Readonly<{ member: FleetMember }>) {
  const agentId = await getVerifiedAgentId(member.name);
  const { limit, spent, autoLimit } = member.budget;
  const depth = Math.min(depthOf(member.name), TONE_BY_DEPTH.length - 1);
  const tone = TONE_BY_DEPTH[depth] ?? 'blue';
  const { ink } = CARD_TONES[tone];
  const label = `${formatAmount(spent)} of ${formatAmount(limit)} USDC spent`;

  return (
    <li>
      <NameCard
        tone={tone}
        kicker={
          member.parent === null
            ? 'Root'
            : `${ROLE_BY_DEPTH[depth] ?? 'Agent'}, below ${member.name.split('.').slice(1).join('.')}`
        }
        title={member.name.split('.', 1)[0] ?? member.name}
        bubble={member.name}
      >
        <div className="mt-auto pt-8">
          <p className="font-serif text-3xl leading-none tabular-nums">
            {formatAmount(spent)}
            <span className="text-lg"> of {formatAmount(limit)} USDC</span>
          </p>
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
                width: `${limit === 0n ? 0 : Math.min(100, Number((spent * 100n) / limit))}%`,
              }}
            />
          </div>
          <dl className="mt-4 space-y-1 text-sm">
            {member.parent !== null && (
              <div className="flex justify-between gap-3">
                <dt>Pays without asking</dt>
                <dd className="tabular-nums">up to {formatAmount(autoLimit)} USDC</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt>Resolves to</dt>
              <dd className="font-mono">
                {member.address === null ? (
                  <span className="font-sans font-medium text-red-800">
                    nothing, branch cut off
                  </span>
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
                <dd>agent {agentId}, verified</dd>
              </div>
            )}
          </dl>
        </div>
      </NameCard>
    </li>
  );
}

export async function FleetTree() {
  const fleet = await getFleet();
  // Sorting by reversed labels puts every name directly after its parent.
  const ordered = fleet.toSorted((a, b) =>
    a.name
      .split('.')
      .toReversed()
      .join('.')
      .localeCompare(b.name.split('.').toReversed().join('.')),
  );

  return (
    <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {ordered.map((member) => (
        <MemberCard key={member.node} member={member} />
      ))}
    </ul>
  );
}
