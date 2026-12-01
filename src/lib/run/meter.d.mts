export declare const METER_VERSION: number;
export declare const ENGINE: string;
export declare const FROZEN_CLOCK_MS: number;
export declare const MEMORY_LIMIT: number;
export declare const STACK_LIMIT: number;
export declare const MAX_OUTPUT_CHARS: number;
export declare const MAX_LOG_LINES: number;
export declare const MAX_LOG_CHARS: number;
export declare const STATUS: { SUCCEEDED: 1; FAILED: 2; HALTED: 3 };
export declare const STATUS_NAME: Record<number, string>;
export type AttemptResult = {
  attempt: number;
  status: 1 | 2 | 3;
  units: number;
  allowance?: number;
  value: unknown;
  error: string | null;
  log: string[];
  outputText: string;
  ms: number;
  aborted: boolean;
};
export type TaskParams = {
  script: string;
  input: string;
  scriptHash: string;
  inputHash: string;
  budgetUnits: number;
  maxUnitsPerAttempt: number;
  maxAttempts: number;
  wallLimitMs?: number;
  onAttempt?: (a: AttemptResult) => void;
};
export type TaskResult = { attempts: AttemptResult[]; unitsUsed: number; finalAttempt: number; aborted: boolean; state: "Succeeded" | "Exhausted" };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Engine = any;
export declare function seedOf(scriptHash: string, inputHash: string, attempt: number): number;
export declare function allowanceOf(budgetUnits: number, unitsUsed: number, maxUnitsPerAttempt: number): number;
export declare function canonical(value: unknown): string;
export declare function runAttempt(
  QuickJS: Engine,
  p: { script: string; input: string; attempt: number; maxAttempts: number; allowance: number; lastError: string | null; scriptHash: string; inputHash: string; wallLimitMs?: number },
): AttemptResult;
export declare function runTask(QuickJS: Engine, p: TaskParams): TaskResult;
