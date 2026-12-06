import { BaseError, ContractFunctionRevertedError, decodeErrorResult, type Hex } from 'viem';

import { guardAbi } from './generated/guard-abi.ts';

/** A refusal by the Guard, named after the custom error it reverted with. */
export interface Refusal {
  name: string;
  args: readonly unknown[];
  /** One sentence a person can read. */
  reason: string;
}

const REASONS: Record<string, string> = {
  NotController: 'The caller is not the address this name resolves to.',
  UnknownName: 'This name has no budget in the Guard.',
  NotDirectChild: 'The new name is not directly below its parent.',
  ExceedsParent: 'A child cannot be given a larger limit than its parent.',
  AutoLimitExceedsParent: 'A child cannot pay more on its own than its parent can.',
  OverBudget: 'The payment does not fit in the budget for this period.',
  AncestorRevoked: 'A name above this agent no longer resolves, so the branch is cut off.',
  PayeeNotAllowed: 'The payee name is not on the allow list.',
  PayeeUnresolved: 'The payee name does not resolve to an address.',
  PayeeChanged: 'The payee address record changed and is still in its cooldown.',
  CooldownActive: 'The changed payee address cannot be accepted yet.',
  UnknownProposal: 'There is no such proposal.',
  ZeroAmount: 'The amount is zero.',
  EnforcedPause: 'The Guard is paused.',
  AboveAutoLimit: 'A swap payment must be within the automatic limit; larger ones use pay.',
  NoPayeeToken: 'The payee has no preferred token set.',
  SwapDisabled: 'Swapping is switched off on this Guard.',
};

function toRefusal(name: string, args: readonly unknown[] = []): Refusal {
  return { name, args, reason: REASONS[name] ?? `The Guard refused with ${name}.` };
}

/** Decodes raw revert data from the Guard. Returns null when it is not a Guard error. */
export function decodeRefusal(data: Hex): Refusal | null {
  try {
    const { errorName, args } = decodeErrorResult({ abi: guardAbi, data });
    return toRefusal(errorName, args);
  } catch {
    return null;
  }
}

/** Extracts the refusal from an error thrown by a viem contract call. */
export function refusalFromError(error: unknown): Refusal | null {
  if (!(error instanceof BaseError)) return null;
  const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  if (!(reverted instanceof ContractFunctionRevertedError)) return null;

  const name = reverted.data?.errorName;
  return name === undefined ? null : toRefusal(name, reverted.data?.args);
}
