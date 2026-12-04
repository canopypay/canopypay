import { type Address, type Hex, parseAbi, parseEventLogs, type PublicClient } from 'viem';

import { deployment } from './deployment.ts';
import type { SigningWallet } from './guard.ts';
import { dnsEncode, parentName } from './names.ts';
import { resolveAddress, resolveText } from './resolve.ts';
import { findRegistry } from './spawn.ts';

/** ERC-8004 IdentityRegistry on Ethereum Sepolia. */
export const IDENTITY_REGISTRY: Address = '0x8004A818BFB912233c491871b3d84c89A494BD9e';
/** The same registry as an ERC-7930 interoperable address: eip155, chain 11155111. */
const REGISTRY_ERC7930 = '0x0001000003aa36a7148004a818bfb912233c491871b3d84c89a494bd9e';
const REGISTRATION_TYPE = 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1';
const DATA_URI_PREFIX = 'data:application/json;base64,';

const identityAbi = parseAbi([
  'function register(string agentURI) returns (uint256 agentId)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]);
const registryAbi = parseAbi(['function getResolver(string label) view returns (address)']);
const resolverAbi = parseAbi(['function setText(bytes name, string key, string value)']);

/** The ENSIP-25 text record key that links a name to its ERC-8004 entry. */
export function registrationKey(agentId: bigint): string {
  return `agent-registration[${REGISTRY_ERC7930}][${agentId}]`;
}

/** The ERC-8004 registration file for a name, stored on chain as a data URI. */
export function registrationUri(name: string): string {
  const file = {
    type: REGISTRATION_TYPE,
    name,
    description: `Canopy agent ${name}. Spends only through the Guard at ${deployment.guard}.`,
    endpoints: [{ name: 'ENS', endpoint: name, version: 'v1' }],
  };
  return DATA_URI_PREFIX + Buffer.from(JSON.stringify(file)).toString('base64');
}

/** Registers the wallet's agent in the ERC-8004 registry. The wallet becomes the owner. */
export async function registerIdentity(
  client: PublicClient,
  wallet: SigningWallet,
  name: string,
): Promise<bigint> {
  const hash = await wallet.writeContract({
    address: IDENTITY_REGISTRY,
    abi: identityAbi,
    functionName: 'register',
    args: [registrationUri(name)],
  });
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: 2 });
  const [registered] = parseEventLogs({
    abi: identityAbi,
    logs: receipt.logs,
    eventName: 'Registered',
  });
  if (registered === undefined) throw new Error(`No Registered event in ${hash}`);
  return registered.args.agentId;
}

/** Writes the ENSIP-25 record on `name`. The wallet must administer that name's resolver. */
export async function linkIdentity(
  client: PublicClient,
  resolverAdmin: SigningWallet,
  name: string,
  agentId: bigint,
): Promise<Hex> {
  const registry = await findRegistry(client, parentName(name));
  const resolver = await client.readContract({
    address: registry,
    abi: registryAbi,
    functionName: 'getResolver',
    args: [name.slice(0, name.indexOf('.'))],
  });
  const hash = await resolverAdmin.writeContract({
    address: resolver,
    abi: resolverAbi,
    functionName: 'setText',
    args: [dnsEncode(name), registrationKey(agentId), '1'],
  });
  await client.waitForTransactionReceipt({ hash, confirmations: 2 });
  return hash;
}

/** Each direction of the link between a name and its ERC-8004 entry. */
export interface IdentityCheck {
  /** The name's ENSIP-25 record points at the registry entry. */
  nameClaimsEntry: boolean;
  /** The entry's registration file names this ENS name. */
  entryClaimsName: boolean;
  /** The entry is owned by the address the name resolves to. */
  ownerIsController: boolean;
}

function doesFileNameEns(uri: string, name: string): boolean {
  if (!uri.startsWith(DATA_URI_PREFIX)) return false;
  try {
    const file = JSON.parse(
      Buffer.from(uri.slice(DATA_URI_PREFIX.length), 'base64').toString('utf8'),
    ) as { endpoints?: unknown };
    return (
      Array.isArray(file.endpoints) &&
      file.endpoints.some(
        (entry: { name?: unknown; endpoint?: unknown }) =>
          entry.name === 'ENS' && entry.endpoint === name,
      )
    );
  } catch {
    return false;
  }
}

/** Checks the link between a name and an ERC-8004 entry in both directions. */
export async function verifyIdentity(
  client: PublicClient,
  name: string,
  agentId: bigint,
): Promise<IdentityCheck> {
  const entry = { address: IDENTITY_REGISTRY, abi: identityAbi, args: [agentId] } as const;
  const [record, uri, owner, controller] = await Promise.all([
    resolveText(client, name, registrationKey(agentId)),
    client.readContract({ ...entry, functionName: 'tokenURI' }),
    client.readContract({ ...entry, functionName: 'ownerOf' }),
    resolveAddress(client, name),
  ]);
  return {
    nameClaimsEntry: record !== null,
    entryClaimsName: doesFileNameEns(uri, name),
    ownerIsController: controller !== null && owner === controller,
  };
}
