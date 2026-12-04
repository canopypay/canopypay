import {
  type Address,
  encodeFunctionData,
  type Hex,
  hexToBigInt,
  parseAbi,
  type PublicClient,
  zeroAddress,
} from 'viem';

import { deployment } from './deployment.ts';
import { guardAbi } from './generated/guard-abi.ts';
import { allocate, type SigningWallet } from './guard.ts';
import { dnsEncode, nodeOf } from './names.ts';

/** ENSv2 contracts on Sepolia used to create a subname. */
const VERIFIABLE_FACTORY: Address = '0xDa70306C98E97eCe36F997a21368e53298572991';
const PERMISSIONED_RESOLVER_IMPL: Address = '0x115eb53F0c60696633855F90b138178Fb40b2b2C';

const ALL_ROLES =
  0x11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11_11n;
const COIN_TYPE_ETH = 60n;
const NAME_LIFETIME_SECONDS = 300n * 86_400n;
/** The node simulation underestimates proxy deployments through the factory about fourfold. */
const PROXY_DEPLOY_GAS = 1_500_000n;

/** Public endpoints balance across nodes; a second block keeps the next read from lagging. */
const CONFIRMATIONS = 2;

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
]);

export interface SpawnArgs {
  /** The spawning agent's own name; the wallet must be the address it resolves to. */
  parentName: string;
  /** First label of the new name: `research` gives `research.<parentName>`. */
  label: string;
  /** The address the new name resolves to, which becomes its controller. */
  childAddress: Address;
  limit: bigint;
  period: bigint;
  autoLimit: bigint;
}

/** The registry that holds the subnames of `name`, found by walking down from the root. */
export async function findRegistry(client: PublicClient, name: string): Promise<Address> {
  if (!name.endsWith(deployment.rootName)) throw new Error(`${name} is outside the fleet`);
  const labels = name.slice(0, -deployment.rootName.length).split('.').filter(Boolean);

  let registry = deployment.rootRegistry;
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
 * Creates a subname below the caller's own name and gives it a budget carved from the caller's.
 * Four transactions, each confirmed before the next: resolver, address record, name, budget.
 */
export async function spawnChild(
  client: PublicClient,
  wallet: SigningWallet,
  args: SpawnArgs,
): Promise<{ name: string; transactions: Hex[] }> {
  const name = `${args.label}.${args.parentName}`;
  const account = wallet.account;
  const transactions: Hex[] = [];
  const send = async (hash: Hex): Promise<void> => {
    await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
    transactions.push(hash);
  };

  // Ask the Guard first, so a budget it would refuse costs no ENS transactions.
  await client.simulateContract({
    address: deployment.guard,
    abi: guardAbi,
    account,
    functionName: 'allocate',
    args: [dnsEncode(args.parentName), dnsEncode(name), args.limit, args.period, args.autoLimit],
  });

  const registry = await findRegistry(client, args.parentName);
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

  await send(
    await wallet.writeContract({
      address: resolver,
      abi: resolverAbi,
      functionName: 'setAddress',
      args: [dnsEncode(name), COIN_TYPE_ETH, args.childAddress],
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

  await send(
    await allocate(client, wallet, {
      parentName: args.parentName,
      childName: name,
      limit: args.limit,
      period: args.period,
      autoLimit: args.autoLimit,
    }),
  );

  return { name, transactions };
}
