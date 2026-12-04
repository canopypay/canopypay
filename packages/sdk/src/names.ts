import { bytesToString, type Hex, hexToBytes, toHex } from 'viem';
import { namehash, packetToBytes } from 'viem/ens';

/** DNS-encodes a name, the form the Guard takes: `ops.acme.eth` becomes `\x03ops\x04acme\x03eth\x00`. */
export function dnsEncode(name: string): Hex {
  return toHex(packetToBytes(name));
}

/** Reverses {@link dnsEncode}. */
export function dnsDecode(encoded: Hex): string {
  const bytes = hexToBytes(encoded);
  const labels: string[] = [];
  let offset = 0;

  for (;;) {
    const length = bytes[offset];
    if (length === undefined) throw new Error(`Malformed DNS-encoded name: ${encoded}`);
    if (length === 0) break;
    labels.push(bytesToString(bytes.subarray(offset + 1, offset + 1 + length)));
    offset += 1 + length;
  }
  return labels.join('.');
}

/** The name one label up: `research.ops.acme.eth` gives `ops.acme.eth`. */
export function parentName(name: string): string {
  const dot = name.indexOf('.');
  if (dot === -1) throw new Error(`Name has no parent: ${name}`);
  return name.slice(dot + 1);
}

/** The ENS node of a name, the key the Guard stores budgets and payees under. */
export function nodeOf(name: string): Hex {
  return namehash(name);
}
