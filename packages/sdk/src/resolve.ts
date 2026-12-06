import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  decodeFunctionResult,
  encodeFunctionData,
  type Hex,
  parseAbi,
  type PublicClient,
  zeroAddress,
} from 'viem';

import { deployment } from './deployment.ts';
import { dnsEncode, nodeOf } from './names.ts';

const universalResolverAbi = parseAbi([
  'function resolve(bytes name, bytes data) view returns (bytes result, address resolver)',
]);
const resolverAbi = parseAbi([
  'function addr(bytes32 node) view returns (address)',
  'function text(bytes32 node, string key) view returns (string)',
]);

async function resolve(client: PublicClient, name: string, data: Hex): Promise<Hex | null> {
  try {
    const [result] = await client.readContract({
      address: deployment.universalResolver,
      abi: universalResolverAbi,
      functionName: 'resolve',
      args: [dnsEncode(name), data],
    });
    return result;
  } catch (error) {
    // An unregistered name or one without a resolver reverts; both mean "not set".
    // Anything else, such as a node that does not answer, says nothing about the name.
    const isRevert =
      error instanceof BaseError &&
      error.walk((cause) => cause instanceof ContractFunctionRevertedError) !== null;
    if (isRevert) return null;
    throw error;
  }
}

/** The address a name resolves to, read the same way the Guard reads it. */
export async function resolveAddress(client: PublicClient, name: string): Promise<Address | null> {
  const data = encodeFunctionData({ abi: resolverAbi, functionName: 'addr', args: [nodeOf(name)] });
  const result = await resolve(client, name, data);
  if (result === null || result === '0x') return null;

  const address = decodeFunctionResult({ abi: resolverAbi, functionName: 'addr', data: result });
  return address === zeroAddress ? null : address;
}

/** A text record of a name, or null when it is not set. */
export async function resolveText(
  client: PublicClient,
  name: string,
  key: string,
): Promise<string | null> {
  const data = encodeFunctionData({
    abi: resolverAbi,
    functionName: 'text',
    args: [nodeOf(name), key],
  });
  const result = await resolve(client, name, data);
  if (result === null || result === '0x') return null;

  const text = decodeFunctionResult({ abi: resolverAbi, functionName: 'text', data: result });
  return text === '' ? null : text;
}
