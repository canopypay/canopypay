import sepolia from '@canopypay/contracts/deployments/sepolia.json' with { type: 'json' };
import {
  type Address,
  getAddress,
  type Hex,
  isAddressEqual,
  parseAbi,
  parseEventLogs,
  type PublicClient,
} from 'viem';

import { type Deployment, deployment } from './deployment.ts';
import { factoryAbi } from './generated/factory-abi.ts';
import { guardAbi } from './generated/guard-abi.ts';
import { type SigningWallet } from './guard.ts';
import { dnsDecode } from './names.ts';

/** ENSv2 on Sepolia: the registry of `.eth` names and its registrar. */
const ETH_REGISTRY: Address = '0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4';
const ETH_REGISTRAR: Address = '0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3';

const registrarAbi = parseAbi([
  'function isAvailable(string label) view returns (bool)',
  'function MIN_COMMITMENT_AGE() view returns (uint64)',
]);
const registryAbi = parseAbi(['function getSubregistry(string label) view returns (address)']);
const tokenAbi = parseAbi(['function mint(address to, uint256 amount)']);

/** Estimates on public Sepolia endpoints run low for contract creation; this leaves headroom. */
const GAS_HEADROOM_PERCENT = 150n;
const CONFIRMATIONS = 2;

const factory = {
  address: getAddress(sepolia.factory.address),
  abi: factoryAbi,
} as const;
const factoryDeployBlock = BigInt(sepolia.factory.deployBlock);

/** How a new Guard starts. Amounts are in token base units, periods in seconds. */
export interface Terms {
  rootLimit: bigint;
  rootPeriod: bigint;
  payeeCooldown: bigint;
  /** Test tokens minted into the new Guard. */
  treasury: bigint;
}

export interface Organisation {
  guard: Address;
  rootName: string;
}

export async function isLabelAvailable(client: PublicClient, label: string): Promise<boolean> {
  return client.readContract({
    address: ETH_REGISTRAR,
    abi: registrarAbi,
    functionName: 'isAvailable',
    args: [label],
  });
}

/** Seconds that must pass between {@link reserveName} and {@link launchOrganisation}. */
export async function readCommitmentAge(client: PublicClient): Promise<bigint> {
  return client.readContract({
    address: ETH_REGISTRAR,
    abi: registrarAbi,
    functionName: 'MIN_COMMITMENT_AGE',
  });
}

/** Step one of starting an organisation: reserves `label.eth` for the wallet. */
export async function reserveName(
  client: PublicClient,
  wallet: SigningWallet,
  label: string,
  secret: Hex,
): Promise<Hex> {
  const call = { ...factory, functionName: 'reserve', args: [label, secret] } as const;
  const gas = await client.estimateContractGas({ ...call, account: wallet.account });
  const hash = await wallet.writeContract({ ...call, gas: (gas * GAS_HEADROOM_PERCENT) / 100n });
  await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
  return hash;
}

/** Step two: registers `label.eth` to the wallet and creates the Guard it owns. */
export async function launchOrganisation(
  client: PublicClient,
  wallet: SigningWallet,
  args: { label: string; secret: Hex; terms: Terms },
): Promise<{ hash: Hex; guard: Address }> {
  const call = {
    ...factory,
    functionName: 'launch',
    args: [args.label, args.secret, args.terms],
  } as const;
  const gas = await client.estimateContractGas({ ...call, account: wallet.account });
  const hash = await wallet.writeContract({ ...call, gas: (gas * GAS_HEADROOM_PERCENT) / 100n });
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });

  const [created] = parseEventLogs({
    abi: factoryAbi,
    eventName: 'GuardCreated',
    logs: receipt.logs,
  });
  if (created === undefined) throw new Error(`Transaction ${hash} created no Guard`);
  return { hash, guard: created.args.guard };
}

/** Every organisation `owner` started through the factory, oldest first. */
export async function readOrganisationsOf(
  client: PublicClient,
  owner: Address,
): Promise<Organisation[]> {
  const logs = await client.getContractEvents({
    ...factory,
    eventName: 'GuardCreated',
    args: { owner },
    fromBlock: factoryDeployBlock,
  });
  const organisations: Organisation[] = [];
  for (const { args } of logs) {
    if (args.guard === undefined || args.rootName === undefined) continue;
    organisations.push({ guard: args.guard, rootName: dnsDecode(args.rootName) });
  }
  return organisations;
}

/**
 * What the SDK needs to work with any Guard made by the factory, read from the chain.
 * Returns null when the factory never created `guard`.
 */
export async function loadDeployment(
  client: PublicClient,
  guard: Address,
): Promise<Deployment | null> {
  if (isAddressEqual(guard, deployment.guard)) return deployment;

  const [log] = await client.getContractEvents({
    ...factory,
    eventName: 'GuardCreated',
    args: { guard },
    fromBlock: factoryDeployBlock,
  });
  if (log === undefined) return null;

  const rootName = dnsDecode(
    await client.readContract({ address: guard, abi: guardAbi, functionName: 'rootName' }),
  );
  const rootRegistry = await client.readContract({
    address: ETH_REGISTRY,
    abi: registryAbi,
    functionName: 'getSubregistry',
    args: [rootName.split('.', 1)[0] ?? ''],
  });
  return { ...deployment, guard, guardDeployBlock: log.blockNumber, rootName, rootRegistry };
}

/** Mints test tokens into a Guard. The Sepolia test token lets anyone mint. */
export async function fundTreasury(
  wallet: SigningWallet,
  amount: bigint,
  target: Deployment = deployment,
): Promise<Hex> {
  return wallet.writeContract({
    address: target.token,
    abi: tokenAbi,
    functionName: 'mint',
    args: [target.guard, amount],
  });
}
