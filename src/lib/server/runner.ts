import "server-only";
import { createRequire } from "node:module";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import type { Hex } from "viem";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { runTask, METER_VERSION, STATUS } from "@/lib/run/meter.mjs";
import { RECEIPT_TYPES, domainOf, digestOf, hashText, toJson, type Receipt, type ReceiptJson } from "@/lib/run/receipt";
import { readSource, readTask } from "@/lib/server/book";

/*
 * The hosted runner: runs a task's published script on this server with the same metering rules as the browser and signs
 * one EIP-712 receipt per attempt with RETRIQ_RUNNER_KEY. It only serves tasks that name its address as runner. It never
 * sends a transaction: the developer records the signed receipts from their own wallet.
 *
 * Env (all optional; without RETRIQ_RUNNER_KEY the site says "runner not configured on this site yet"):
 *   RETRIQ_RUNNER_KEY              0x + 64 hex: the runner's private key (a dedicated key, never a funded treasury key)
 *   RETRIQ_RUNNER_MIN_PRICE_WEI    lowest price per CU it accepts, in wei of HYPE (default 0)
 *   RETRIQ_RUNNER_MAX_UNITS        largest task budget it runs, in CU (default 40,000; hard ceiling 100,000)
 */

const HARD_MAX_UNITS = 100_000;
/** Wall-clock safety stop per request. An attempt stopped by it is never signed (wall time is not deterministic). */
const WALL_LIMIT_MS = 25_000;

export type RunnerConfig =
  | { configured: false; reason: string }
  | { configured: true; address: Hex; minPriceWei: bigint; maxUnits: number; account: PrivateKeyAccount };

let cached: RunnerConfig | null = null;

export function runnerConfig(): RunnerConfig {
  if (cached) return cached;
  const key = process.env.RETRIQ_RUNNER_KEY ?? "";
  if (!key) return (cached = { configured: false, reason: "runner not configured on this site yet" });
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) return (cached = { configured: false, reason: "RETRIQ_RUNNER_KEY is set but is not 0x + 64 hex" });
  const account = privateKeyToAccount(key as Hex);
  const min = process.env.RETRIQ_RUNNER_MIN_PRICE_WEI ?? "0";
  const max = Number(process.env.RETRIQ_RUNNER_MAX_UNITS ?? "40000");
  return (cached = {
    configured: true,
    address: account.address,
    minPriceWei: /^\d{1,30}$/.test(min) ? BigInt(min) : 0n,
    maxUnits: Number.isInteger(max) && max > 0 ? Math.min(max, HARD_MAX_UNITS) : 40_000,
    account,
  });
}

/** What /api/runner tells the site (never the key). */
export function runnerStatus() {
  const c = runnerConfig();
  if (!c.configured) return { configured: false as const, reason: c.reason };
  return { configured: true as const, address: c.address, minPriceWei: c.minPriceWei.toString(), maxUnits: c.maxUnits, meterVersion: METER_VERSION };
}

let enginePromise: Promise<unknown> | null = null;
function engine() {
  const require = createRequire(import.meta.url);
  enginePromise ??= (async () => {
    const { newQuickJSWASMModuleFromVariant } = require("quickjs-emscripten-core");
    const variant = require("@jitl/quickjs-wasmfile-release-sync").default;
    return newQuickJSWASMModuleFromVariant(variant);
  })();
  return enginePromise;
}

export type SignedReceipt = { receipt: ReceiptJson; signature: Hex; digest: Hex; output: string };

export class RunnerRefusal extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const inflight = new Map<number, Promise<{ receipts: SignedReceipt[]; recorded: number }>>();

/** Runs task `id` (single flight per task) and signs a receipt for every attempt not yet recorded on chain. */
export function runHosted(id: number) {
  let p = inflight.get(id);
  if (!p) {
    p = doRun(id).finally(() => inflight.delete(id));
    inflight.set(id, p);
  }
  return p;
}

async function doRun(id: number): Promise<{ receipts: SignedReceipt[]; recorded: number }> {
  const c = runnerConfig();
  if (!c.configured) throw new RunnerRefusal(c.reason, 503);
  if (!bookLive()) throw new RunnerRefusal("RetriqReceiptBook is not deployed yet.", 503);
  const task = await readTask(id);
  if (!task) throw new RunnerRefusal(`Task ${id} does not exist.`, 404);
  if (task.state !== 1) throw new RunnerRefusal(`Task ${id} is not open.`);
  if (task.runner.toLowerCase() !== c.address.toLowerCase()) throw new RunnerRefusal(`Task ${id} names runner ${task.runner}; this site's runner is ${c.address}.`);
  if (task.meterVersion !== METER_VERSION) throw new RunnerRefusal(`Task ${id} asks for metering version ${task.meterVersion}; this runner implements version ${METER_VERSION}.`);
  if (BigInt(task.pricePerUnit) < c.minPriceWei) throw new RunnerRefusal(`This runner's lowest price is ${c.minPriceWei} wei per CU.`);
  if (task.budgetUnits > c.maxUnits) throw new RunnerRefusal(`This runner runs budgets up to ${c.maxUnits} CU; task ${id} has ${task.budgetUnits}.`);
  if (task.deadline * 1000 < Date.now() + 60_000) throw new RunnerRefusal(`Task ${id} is too close to its deadline.`);
  const source = await readSource(id);
  if (!source) throw new RunnerRefusal(`The published script of task ${id} could not be read from the chain.`, 503);
  const scriptHash = hashText(source.script);
  const inputHash = hashText(source.input);
  if (scriptHash !== task.scriptHash || inputHash !== task.inputHash) throw new RunnerRefusal("The published script does not match the task's hashes.", 500);

  const QuickJS = await engine();
  const result = runTask(QuickJS, {
    script: source.script,
    input: source.input,
    scriptHash,
    inputHash,
    budgetUnits: task.budgetUnits,
    maxUnitsPerAttempt: task.maxUnitsPerAttempt,
    maxAttempts: task.maxAttempts,
    wallLimitMs: WALL_LIMIT_MS,
  });
  if (result.aborted) throw new RunnerRefusal("The run hit this server's wall-clock limit, so nothing was signed. Use a smaller budget.", 422);

  const book = CONTRACTS.book as Hex;
  const out: SignedReceipt[] = [];
  for (const a of result.attempts) {
    if (a.attempt <= task.attempts) continue; // already recorded on chain
    const r: Receipt = {
      taskId: BigInt(id),
      attempt: a.attempt,
      scriptHash,
      inputHash,
      computeUnits: BigInt(a.units),
      cost: BigInt(a.units) * BigInt(task.pricePerUnit),
      status: a.status,
      outputHash: hashText(a.outputText),
      durationMs: Math.min(a.ms, 2 ** 32 - 1),
      runner: c.address,
    };
    const signature = await c.account.signTypedData({ domain: domainOf(CHAIN.id, book), types: RECEIPT_TYPES, primaryType: "Receipt", message: r });
    out.push({ receipt: toJson(r), signature, digest: digestOf(r, CHAIN.id, book), output: a.outputText });
    if (a.status === STATUS.SUCCEEDED) break;
  }
  return { receipts: out, recorded: task.attempts };
}
