import { OPEN_REASONS, reasonWords } from "./receipt";

/** Bit 0 of checkOpen: no runner address. A visitor without a wallet has not named one yet. */
const NO_RUNNER = 1n;

export type LiveOpenCheck = {
  /** True when the book accepts every setting it can judge from this form. */
  accepted: boolean;
  /** Reasons the book gave, in plain words, excluding the runner when none was named. */
  refusals: string[];
  /** True when the call was made without a runner, so the runner rule was left out of the answer. */
  runnerPending: boolean;
};

/**
 * Reads checkOpen's reason bits for the live check on /run. Without a wallet the call carries the zero address as
 * runner, so the book always flags "no runner address"; that one bit is reported as pending, not as a refusal.
 */
export function readOpenCheck(bits: bigint, runnerNamed: boolean): LiveOpenCheck {
  const judged = runnerNamed ? bits : bits & ~NO_RUNNER;
  const refusals = reasonWords(judged, OPEN_REASONS);
  return { accepted: refusals.length === 0, refusals, runnerPending: !runnerNamed };
}
