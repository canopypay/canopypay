import {
  type Address,
  encodeFunctionData,
  type Hex,
  hexToBigInt,
  parseAbi,
  type PublicClient,
  zeroAddress,
} from 'viem';

import { type Deployment, deployment } from './deployment.ts';
import { guardAbi } from './generated/guard-abi.ts';
import { allocate, confirm, type SigningWallet } from './guard.ts';
import { dnsDecode, dnsEncode, nodeOf } from './names.ts';

/** ENSv2 contracts on Sepolia used to create a subname. */
const VERIFIABLE_FACTORY: Address = '0xDa70306C98E97eCe36F997a21368e53298572991';
const PERMISSIONED_RESOLVER_IMPL: Address = '0x115eb53F0c60696633855F90b138178Fb40b2b2C';

const ALL_ROLES =
  0x11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11n;
const COIN_TYPE_ETH = 60n;
const NAME_LIFETIME_SECONDS = 300n * 86_400n;
/** The node simulation underestimates proxy deployments through the factory about fourfold. */
const PROXY_DEPLOY_GAS = 1_500_000n;

const factoryAbi = parseAbi([
  'function deployProxy(address implementation, uint256 salt, bytes data) returns (address)',
  'function predictProxyAddress(address deployer, uint256 salt) view returns (address)',
]);
const registryAbi = parseAbi([
  'function register(string label, address owner, address registry, address resolver, uint256 roleBitmap, uint64 expiry) returns (uint256)',
  'function getSubregistry(string label) view returns (address)',
]);
const resolverAbi = parseAbi([
  'struct Grant { address account; uint256 roleBitmap; }',
  'function initialize(Grant[] grants, bytes[] calls)',
  'function setAddress(bytes name, uint256 coinType, bytes addressBytes)',
  'function setText(bytes name, string key, string value)',
  'function multicall(bytes[] data) returns (bytes[] results)',
]);

export interface NameArgs {
  /** The name the new one goes under; the wallet must be allowed to register in its registry. */
  parentName: string;
  /** First label of the new name: `research` gives `research.<parentName>`. */
  label: string;
  /** The address the new name resolves to, which becomes its controller. */
  address: Address;
  /** Text records written with the address, such as `skills` and `scope`. Empty ones are left out. */
  records?: Readonly<Record<string, string>> | undefined;
}

export interface SpawnArgs {
  /** The spawning agent's own name; the wallet must be the address it resolves to. */
  parentName: string;
  /** First label of the new name: `research` gives `research.<parentName>`. */
  label: string;
  /** The address the new name resolves to, which becomes its controller. */
  childAddress: Address;
  /** Text records for the new name; see {@link NameArgs.records}. */
  records?: Readonly<Record<string, string>> | undefined;
  limit: bigint;
  period: bigint;
  autoLimit: bigint;
}

/** The registry that holds the subnames of `name`, found by walking down from the root. */
export async function findRegistry(
  client: PublicClient,
  name: string,
  target: Deployment = deployment,
): Promise<Address> {
  if (!name.endsWith(target.rootName)) throw new Error(`${name} is outside the fleet`);
  const labels = name.slice(0, -target.rootName.length).split('.').filter(Boolean);

  let registry = target.rootRegistry;
  for (const label of labels.toReversed()) {
    registry = await client.readContract({
      address: registry,
      abi: registryAbi,
      functionName: 'getSubregistry',
      args: [label],
    });
    if (registry === zeroAddress) throw new Error(`${label} has no registry for subnames`);
  }
  return registry;
}

/**
 * Creates `label.parentName` resolving to `address`. Up to three transactions, each confirmed
 * before the next: resolver, address record, name.
 */
export async function createName(
  client: PublicClient,
  wallet: SigningWallet,
  args: NameArgs,
  target: Deployment = deployment,
): Promise<{ name: string; transactions: Hex[] }> {
  const name = `${args.label}.${args.parentName}`;
  const account = wallet.account;
  const transactions: Hex[] = [];
  const send = async (hash: Hex): Promise<void> => {
    await confirm(client, hash);
    transactions.push(hash);
  };

  const registry = await findRegistry(client, args.parentName, target);
  const salt = hexToBigInt(nodeOf(name));
  const resolver = await client.readContract({
    address: VERIFIABLE_FACTORY,
    abi: factoryAbi,
    functionName: 'predictProxyAddress',
    args: [account.address, salt],
  });

  // Each name gets its own resolver: resolver roles are per record key, not per name.
  if ((await client.getCode({ address: resolver })) === undefined) {
    const initialize = encodeFunctionData({
      abi: resolverAbi,
      functionName: 'initialize',
      args: [[{ account: account.address, roleBitmap: ALL_ROLES }], []],
    });
    await send(
      await wallet.writeContract({
        address: VERIFIABLE_FACTORY,
        abi: factoryAbi,
        functionName: 'deployProxy',
        args: [PERMISSIONED_RESOLVER_IMPL, salt, initialize],
        gas: PROXY_DEPLOY_GAS,
      }),
    );
  }

  // One transaction for the address and every record, so records cost no extra confirmation.
  const encodedName = dnsEncode(name);
  const records = Object.entries(args.records ?? {}).filter(([, value]) => value !== '');
  await send(
    await wallet.writeContract({
      address: resolver,
      abi: resolverAbi,
      functionName: 'multicall',
      args: [
        [
          encodeFunctionData({
            abi: resolverAbi,
            functionName: 'setAddress',
            args: [encodedName, COIN_TYPE_ETH, args.address],
          }),
          ...records.map(([key, value]) =>
            encodeFunctionData({
              abi: resolverAbi,
              functionName: 'setText',
              args: [encodedName, key, value],
            }),
          ),
        ],
      ],
    }),
  );

  const { timestamp } = await client.getBlock();
  await send(
    await wallet.writeContract({
      address: registry,
      abi: registryAbi,
      functionName: 'register',
      args: [
        args.label,
        account.address,
        zeroAddress,
        resolver,
        ALL_ROLES,
        timestamp + NAME_LIFETIME_SECONDS,
      ],
    }),
  );

  return { name, transactions };
}

/**
 * Creates a subname below the caller's own name and gives it a budget carved from the caller's.
 * Four transactions: the three of {@link createName}, then the budget.
 */
export async function spawnChild(
  client: PublicClient,
  wallet: SigningWallet,
  args: SpawnArgs,
  target: Deployment = deployment,
): Promise<{ name: string; transactions: Hex[] }> {
  const budget = {
    parentName: args.parentName,
    childName: `${args.label}.${args.parentName}`,
    limit: args.limit,
    period: args.period,
    autoLimit: args.autoLimit,
  };

  // Ask the Guard first, so a budget it would refuse costs no ENS transactions.
  await client.simulateContract({
    address: target.guard,
    abi: guardAbi,
    account: wallet.account,
    functionName: 'allocate',
    args: [
      dnsEncode(budget.parentName),
      dnsEncode(budget.childName),
      budget.limit,
      budget.period,
      budget.autoLimit,
    ],
  });

  const { name, transactions } = await createName(
    client,
    wallet,
    {
      parentName: args.parentName,
      label: args.label,
      address: args.childAddress,
      records: args.records,
    },
    target,
  );
  const hash = await allocate(client, wallet, budget, target);
  await confirm(client, hash);
  return { name, transactions: [...transactions, hash] };
}

/**
 * Lets the Guard pay `name`, pinned to the address it resolves to now. Owner only.
 * Simulates first, so a refusal throws before any gas is spent; see `refusalFromError`.
 */
export async function allowPayee(
  client: PublicClient,
  wallet: SigningWallet,
  name: string,
  target: Deployment = deployment,
): Promise<Hex> {
  const { request } = await client.simulateContract({
    address: target.guard,
    abi: guardAbi,
    account: wallet.account,
    functionName: 'setPayeeAllowed',
    args: [dnsEncode(name), true],
  });
  return wallet.writeContract(request);
}

/** Every name the Guard may pay now, with the address it is pinned to, from its own events. */
export async function readPayees(
  client: PublicClient,
  target: Deployment = deployment,
): Promise<{ name: string; address: Address }[]> {
  const query = { address: target.guard, abi: guardAbi, fromBlock: target.guardDeployBlock };
  const [allowedLogs, changeLogs] = await Promise.all([
    client.getContractEvents({ ...query, eventName: 'PayeeAllowed' }),
    client.getContractEvents({ ...query, eventName: 'PayeeChangeAccepted' }),
  ]);
  const logs = [...allowedLogs, ...changeLogs].toSorted((first, second) =>
    first.blockNumber === second.blockNumber
      ? first.logIndex - second.logIndex
      : Number(first.blockNumber - second.blockNumber),
  );

  // Later events replace earlier ones for the same name; an accepted change moves the pin.
  const payees = new Map<Hex, { name: string; address: Address | null }>();
  for (const log of logs) {
    const { payeeNode, accepted } = log.args;
    if (payeeNode === undefined || accepted === undefined) continue;
    if (log.eventName === 'PayeeChangeAccepted') {
      const payee = payees.get(payeeNode);
      if (payee !== undefined) payee.address = accepted;
    } else if (log.args.payeeName !== undefined) {
      payees.set(payeeNode, {
        name: dnsDecode(log.args.payeeName),
        address: log.args.allowed === true ? accepted : null,
      });
    }
  }
  const allowed: { name: string; address: Address }[] = [];
  for (const { name, address } of payees.values()) {
    if (address !== null) allowed.push({ name, address });
  }
  return allowed;
}
