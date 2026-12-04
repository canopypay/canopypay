import { TOKEN_DECIMALS } from '@canopypay/sdk';
import { formatUnits } from 'viem';

/** Token base units as a plain amount: 25000000n becomes "25". */
export function formatAmount(amount: bigint): string {
  return Number(formatUnits(amount, TOKEN_DECIMALS)).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
