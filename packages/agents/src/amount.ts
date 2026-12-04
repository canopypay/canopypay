import { TOKEN_DECIMALS } from '@canopypay/sdk';
import { parseUnits } from 'viem';
import { z } from 'zod';

/** A positive decimal amount of USDC with at most six decimals, as the model writes it. */
export const amountSchema = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,6})?$/, 'Use a plain decimal number such as 25 or 12.5')
  .describe('Amount in USDC as a decimal string, for example "25" or "12.5"');

/** Converts a validated amount to token base units. */
export function toBaseUnits(amount: string): bigint {
  return parseUnits(amountSchema.parse(amount), TOKEN_DECIMALS);
}
