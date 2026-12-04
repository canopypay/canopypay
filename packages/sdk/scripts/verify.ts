import { createPublicClient, http, type PublicClient, zeroAddress } from 'viem';
import { sepolia } from 'viem/chains';

import {
  agentIdOf,
  deployment,
  dnsEncode,
  type FleetMember,
  guardAbi,
  readFleet,
  refusalFromError,
  resolveText,
  verifyIdentity,
} from '../src/index.ts';

/**
 * Checks the Guard's promises against the live chain. Needs no wallet and sends nothing:
 * every attack is simulated as a call from the attacker's address.
 */
const STRANGER = '0x000000000000000000000000000000000000dEaD';
const ALLOWED_PAYEE = 'dataco.canopypay.eth';
const UNLISTED_PAYEE = 'vitalik.eth';

const client: PublicClient = createPublicClient({
  chain: sepolia,
  transport: http(process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com', {
    retryCount: 5,
    retryDelay: 1500,
  }),
});
const guard = { address: deployment.guard, abi: guardAbi } as const;

const tally = { failures: 0 };
function report(isPass: boolean, claim: string, detail: string): void {
  if (!isPass) tally.failures += 1;
  console.info(`${isPass ? 'PASS' : 'FAIL'}  ${claim} (${detail})`);
}

/** Simulates a call and returns the name of the Guard error it reverts with, if any. */
async function refusalOf(simulate: () => Promise<unknown>): Promise<string> {
  try {
    await simulate();
    return 'not refused';
  } catch (error) {
    return refusalFromError(error)?.name ?? 'reverted without a Guard error';
  }
}

async function expectRefusal(
  claim: string,
  expected: string,
  simulate: () => Promise<unknown>,
): Promise<void> {
  const actual = await refusalOf(simulate);
  report(actual === expected, claim, actual);
}

function simulatePay(
  from: `0x${string}`,
  agentName: string,
  payeeName: string,
  amount: bigint,
): Promise<unknown> {
  return client.simulateContract({
    ...guard,
    account: from,
    functionName: 'pay',
    args: [dnsEncode(agentName), dnsEncode(payeeName), amount],
  });
}

async function checkAgent(agent: FleetMember, parent: FleetMember): Promise<void> {
  const address = agent.address ?? zeroAddress;
  const agentId = agentIdOf(agent.name);
  if (agentId !== null) {
    const identity = await verifyIdentity(client, agent.name, agentId);
    report(
      identity.nameClaimsEntry && identity.entryClaimsName && identity.ownerIsController,
      `${agent.name} is ERC-8004 agent ${agentId}, linked both ways`,
      `name claims entry: ${identity.nameClaimsEntry}, entry claims name: ${identity.entryClaimsName}, owner is controller: ${identity.ownerIsController}`,
    );
  }
  report(
    agent.budget.limit <= parent.budget.limit,
    `${agent.name} cannot spend more than ${parent.name} allows`,
    `${agent.budget.limit} <= ${parent.budget.limit}`,
  );
  await expectRefusal(
    `${agent.name} cannot pay a name that is not allowed`,
    'PayeeNotAllowed',
    () => simulatePay(address, agent.name, UNLISTED_PAYEE, 1n),
  );
  await expectRefusal(`${agent.name} cannot pay more than its budget`, 'OverBudget', () =>
    simulatePay(address, agent.name, ALLOWED_PAYEE, agent.budget.limit + 1n),
  );
  await expectRefusal(`a stranger cannot pay as ${agent.name}`, 'NotController', () =>
    simulatePay(STRANGER, agent.name, ALLOWED_PAYEE, 1n),
  );
  await expectRefusal(`${agent.name} cannot raise its own budget`, 'NotController', () =>
    client.simulateContract({
      ...guard,
      account: address,
      functionName: 'allocate',
      args: [
        dnsEncode(parent.name),
        dnsEncode(agent.name),
        parent.budget.limit,
        agent.budget.period,
        parent.budget.limit,
      ],
    }),
  );
}

const fleet = await readFleet(client);
const byName = new Map(fleet.map((member) => [member.name, member]));

const guardRecord = await resolveText(client, deployment.rootName, 'guard');
report(
  guardRecord?.toLowerCase() === deployment.guard.toLowerCase(),
  `${deployment.rootName} names its Guard in ENS`,
  guardRecord ?? 'no record',
);

const feeBps = await client.readContract({ ...guard, functionName: 'feeBps' });
const maxFeeBps = await client.readContract({ ...guard, functionName: 'MAX_FEE_BPS' });
report(
  feeBps <= maxFeeBps,
  'the protocol fee is capped at 1%',
  `${feeBps} of at most ${maxFeeBps} bps`,
);

for (const agent of fleet) {
  const parent = agent.parent === null ? undefined : byName.get(agent.parent);
  if (parent !== undefined) await checkAgent(agent, parent);
}

console.info(
  tally.failures === 0 ? '\nAll checks passed.' : `\n${tally.failures} check(s) failed.`,
);
process.exitCode = tally.failures === 0 ? 0 : 1;
