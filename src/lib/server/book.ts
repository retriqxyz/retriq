import "server-only";
import { decodeEventLog, decodeFunctionResult, encodeFunctionData, toEventSelector, type Hex } from "viem";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { BOOK_ABI } from "@/lib/abi";
import { rpc, rpcBatch, rpcCapped } from "@/lib/feeds/rpc";

/*
 * Reads of RetriqReceiptBook for the site and the hosted runner. Everything comes from the chain: eth_call for state,
 * eth_getLogs (Elysium answers from the deploy block with no range limit, up to 10,000 logs) for the published script,
 * transaction hashes and event counts. Nothing is cached across deployments; a read that fails is reported, never guessed.
 */

export type TaskState = {
  id: number;
  developer: Hex;
  runner: Hex;
  budgetUnits: number;
  unitsUsed: number;
  maxUnitsPerAttempt: number;
  maxAttempts: number;
  attempts: number;
  finalAttempt: number;
  state: number;
  pricePerUnit: string;
  escrow: string;
  deadline: number;
  openedAt: number;
  meterVersion: number;
  scriptHash: Hex;
  inputHash: Hex;
};

export type AttemptState = {
  attempt: number;
  computeUnits: number;
  status: number;
  contested: boolean;
  durationMs: number;
  recordedAt: number;
  cost: string;
  outputHash: Hex;
  digest: Hex;
  tx: Hex | null;
  block: number | null;
};

const call = (fn: string, args: readonly unknown[] = []) => ({
  method: "eth_call",
  params: [{ to: CONTRACTS.book, data: encodeFunctionData({ abi: BOOK_ABI, functionName: fn, args } as never) }, "latest"],
});
const decode = <T>(fn: string, data: unknown): T | null => {
  if (typeof data !== "string" || data.length <= 2) return null;
  try {
    return decodeFunctionResult({ abi: BOOK_ABI, functionName: fn, data: data as Hex } as never) as T;
  } catch {
    return null;
  }
};

type RawTask = {
  developer: Hex;
  budgetUnits: bigint;
  maxAttempts: number;
  runner: Hex;
  unitsUsed: bigint;
  attempts: number;
  maxUnitsPerAttempt: bigint;
  finalAttempt: number;
  state: number;
  pricePerUnit: bigint;
  escrow: bigint;
  deadline: bigint;
  openedAt: bigint;
  meterVersion: number;
  scriptHash: Hex;
  inputHash: Hex;
};

function shapeTask(id: number, t: RawTask): TaskState {
  return {
    id,
    developer: t.developer,
    runner: t.runner,
    budgetUnits: Number(t.budgetUnits),
    unitsUsed: Number(t.unitsUsed),
    maxUnitsPerAttempt: Number(t.maxUnitsPerAttempt),
    maxAttempts: Number(t.maxAttempts),
    attempts: Number(t.attempts),
    finalAttempt: Number(t.finalAttempt),
    state: Number(t.state),
    pricePerUnit: t.pricePerUnit.toString(),
    escrow: t.escrow.toString(),
    deadline: Number(t.deadline),
    openedAt: Number(t.openedAt),
    meterVersion: Number(t.meterVersion),
    scriptHash: t.scriptHash,
    inputHash: t.inputHash,
  };
}

export async function taskCount(): Promise<number> {
  const r = await rpc<string>("eth_call", call("taskCount").params);
  return Number(decode<bigint>("taskCount", r) ?? 0n);
}

export async function readTask(id: number): Promise<TaskState | null> {
  const r = await rpc<string>("eth_call", call("getTask", [BigInt(id)]).params);
  const t = decode<RawTask>("getTask", r);
  return t && t.state !== 0 ? shapeTask(id, t) : null;
}

/** The newest `limit` tasks, newest first. */
export async function listTasks(limit = 40): Promise<{ count: number; tasks: TaskState[] }> {
  const count = await taskCount();
  const ids: number[] = [];
  for (let i = count; i >= 1 && ids.length < limit; i--) ids.push(i);
  if (ids.length === 0) return { count, tasks: [] };
  const raw = await rpcBatch<string>(ids.map((id) => call("getTask", [BigInt(id)])));
  const tasks: TaskState[] = [];
  raw.forEach((r, k) => {
    const t = decode<RawTask>("getTask", r);
    if (t && t.state !== 0) tasks.push(shapeTask(ids[k], t));
  });
  return { count, tasks };
}

const topic = (sig: string) => toEventSelector(sig);
export const TOPICS = {
  opened: topic("TaskOpened(uint256,address,address,bytes32,bytes32,uint64,uint64,uint32,uint128,uint64,uint32)"),
  source: topic("TaskSource(uint256,bytes,bytes)"),
  receipt: topic("ReceiptRecorded(uint256,uint32,uint8,uint64,uint128,bytes32,uint32,bytes32)"),
  finished: topic("TaskFinished(uint256,uint8,uint32,uint64,uint128)"),
  close: topic("CloseRequested(uint256,uint64)"),
  contested: topic("AttemptContested(uint256,uint32,bytes32,string)"),
  withdrawn: topic("Withdrawn(address,uint256)"),
};

type Log = { topics: Hex[]; data: Hex; transactionHash: Hex; blockNumber: Hex };

const idTopic = (id: number) => `0x${id.toString(16).padStart(64, "0")}` as Hex;
const fromBlock = () => `0x${Math.max(0, CONTRACTS.block).toString(16)}`;

async function logs(topics: (Hex | Hex[] | null)[], maxBytes = 1_500_000): Promise<Log[]> {
  return rpcCapped<Log[]>("eth_getLogs", [{ address: CONTRACTS.book, fromBlock: fromBlock(), toBlock: "latest", topics }], maxBytes, () => new Error("Too many logs to read in one request."));
}

/** The script and input published when the task was opened (TaskSource), with the opening transaction. */
export async function readSource(id: number): Promise<{ script: string; input: string; tx: Hex; block: number } | null> {
  const found = await logs([TOPICS.source, idTopic(id)]);
  const l = found[0];
  if (!l) return null;
  const ev = decodeEventLog({ abi: BOOK_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] }) as unknown as { args: { script: Hex; input: Hex } };
  const text = (h: Hex) => new TextDecoder().decode(Uint8Array.from((h.slice(2).match(/.{2}/g) ?? []).map((b) => parseInt(b, 16))));
  return { script: text(ev.args.script), input: text(ev.args.input), tx: l.transactionHash, block: Number(BigInt(l.blockNumber)) };
}

export type TaskView = {
  task: TaskState;
  attempts: AttemptState[];
  nextAllowance: number;
  owedDeveloper: string;
  owedRunner: string;
  source: { script: string; input: string; tx: Hex; block: number } | null;
  events: { kind: string; tx: Hex; block: number; detail: string }[];
};

type RawAttempt = { computeUnits: bigint; status: number; contested: boolean; durationMs: number; recordedAt: bigint; cost: bigint; outputHash: Hex; digest: Hex };

export async function readTaskView(id: number): Promise<TaskView | null> {
  const task = await readTask(id);
  if (!task) return null;
  const r = await rpcBatch<string>([call("getAttempts", [BigInt(id)]), call("nextAllowance", [BigInt(id)]), call("owed", [task.developer]), call("owed", [task.runner])]);
  const raw = decode<RawAttempt[]>("getAttempts", r[0]) ?? [];
  const evLogs = await logs([[TOPICS.opened, TOPICS.receipt, TOPICS.finished, TOPICS.close, TOPICS.contested], idTopic(id)]).catch(() => [] as Log[]);
  const txOfAttempt = new Map<number, { tx: Hex; block: number }>();
  const events: TaskView["events"] = [];
  for (const l of evLogs) {
    const block = Number(BigInt(l.blockNumber));
    const t0 = l.topics[0];
    if (t0 === TOPICS.receipt) {
      const attempt = Number(BigInt(l.topics[2]));
      txOfAttempt.set(attempt, { tx: l.transactionHash, block });
      events.push({ kind: "ReceiptRecorded", tx: l.transactionHash, block, detail: `attempt ${attempt}` });
    } else if (t0 === TOPICS.opened) events.push({ kind: "TaskOpened", tx: l.transactionHash, block, detail: "task opened, script published" });
    else if (t0 === TOPICS.finished) events.push({ kind: "TaskFinished", tx: l.transactionHash, block, detail: "task finished" });
    else if (t0 === TOPICS.close) events.push({ kind: "CloseRequested", tx: l.transactionHash, block, detail: "developer closed the task" });
    else if (t0 === TOPICS.contested) events.push({ kind: "AttemptContested", tx: l.transactionHash, block, detail: `attempt ${Number(BigInt(l.topics[2]))} contested` });
  }
  const attempts: AttemptState[] = raw.map((a, i) => ({
    attempt: i + 1,
    computeUnits: Number(a.computeUnits),
    status: Number(a.status),
    contested: a.contested,
    durationMs: Number(a.durationMs),
    recordedAt: Number(a.recordedAt),
    cost: a.cost.toString(),
    outputHash: a.outputHash,
    digest: a.digest,
    tx: txOfAttempt.get(i + 1)?.tx ?? null,
    block: txOfAttempt.get(i + 1)?.block ?? null,
  }));
  const source = await readSource(id).catch(() => null);
  return {
    task,
    attempts,
    nextAllowance: Number(decode<bigint>("nextAllowance", r[1]) ?? 0n),
    owedDeveloper: (decode<bigint>("owed", r[2]) ?? 0n).toString(),
    owedRunner: (decode<bigint>("owed", r[3]) ?? 0n).toString(),
    source,
    events,
  };
}

/** Event counts and book totals for /api/proof. */
export async function bookTotals(): Promise<{ tasks: number; receipts: number; finished: number; contested: number; totalEscrow: string; totalOwed: string }> {
  const [count, r, all] = await Promise.all([
    taskCount(),
    rpcBatch<string>([call("totalEscrow"), call("totalOwed")]),
    logs([[TOPICS.receipt, TOPICS.finished, TOPICS.contested]], 4_000_000),
  ]);
  return {
    tasks: count,
    receipts: all.filter((l) => l.topics[0] === TOPICS.receipt).length,
    finished: all.filter((l) => l.topics[0] === TOPICS.finished).length,
    contested: all.filter((l) => l.topics[0] === TOPICS.contested).length,
    totalEscrow: (decode<bigint>("totalEscrow", r[0]) ?? 0n).toString(),
    totalOwed: (decode<bigint>("totalOwed", r[1]) ?? 0n).toString(),
  };
}

export { bookLive };
