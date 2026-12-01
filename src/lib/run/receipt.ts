import { hashTypedData, keccak256, recoverTypedDataAddress, stringToBytes, type Hex } from "viem";

/*
 * The EIP-712 receipt a runner signs for one attempt. Field order and types are exactly RetriqReceiptBook's RECEIPT_TYPEHASH:
 *   Receipt(uint256 taskId,uint32 attempt,bytes32 scriptHash,bytes32 inputHash,uint64 computeUnits,uint128 cost,uint8 status,
 *           bytes32 outputHash,uint32 durationMs,address runner)
 * Domain: name "RetriqReceiptBook", version "1", the chain id and the book's address.
 */

export const RECEIPT_TYPES = {
  Receipt: [
    { name: "taskId", type: "uint256" },
    { name: "attempt", type: "uint32" },
    { name: "scriptHash", type: "bytes32" },
    { name: "inputHash", type: "bytes32" },
    { name: "computeUnits", type: "uint64" },
    { name: "cost", type: "uint128" },
    { name: "status", type: "uint8" },
    { name: "outputHash", type: "bytes32" },
    { name: "durationMs", type: "uint32" },
    { name: "runner", type: "address" },
  ],
} as const;

export type Receipt = {
  taskId: bigint;
  attempt: number;
  scriptHash: Hex;
  inputHash: Hex;
  computeUnits: bigint;
  cost: bigint;
  status: number;
  outputHash: Hex;
  durationMs: number;
  runner: Hex;
};

/** JSON form (bigints as decimal strings), as stored in a receipt file. */
export type ReceiptJson = Omit<Receipt, "taskId" | "computeUnits" | "cost"> & { taskId: string; computeUnits: string; cost: string };

export type ReceiptFile = {
  kind: "retriq-receipt";
  version: 1;
  chainId: number;
  book: Hex;
  receipt: ReceiptJson;
  signature: Hex;
  /** The output document the output hash commits to (canonical JSON), when the file carries it. */
  output?: string;
};

export const hashText = (text: string): Hex => keccak256(stringToBytes(text));

export const domainOf = (chainId: number, book: Hex) => ({ name: "RetriqReceiptBook", version: "1", chainId, verifyingContract: book }) as const;

export function digestOf(r: Receipt, chainId: number, book: Hex): Hex {
  return hashTypedData({ domain: domainOf(chainId, book), types: RECEIPT_TYPES, primaryType: "Receipt", message: r });
}

export async function signerOf(r: Receipt, signature: Hex, chainId: number, book: Hex): Promise<Hex> {
  return recoverTypedDataAddress({ domain: domainOf(chainId, book), types: RECEIPT_TYPES, primaryType: "Receipt", message: r, signature });
}

/** eth_signTypedData_v4 payload (wallets need the EIP712Domain type spelled out and numbers as strings). */
export function walletTypedData(r: Receipt, chainId: number, book: Hex) {
  return {
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "chainId", type: "uint256" },
        { name: "verifyingContract", type: "address" },
      ],
      ...RECEIPT_TYPES,
    },
    primaryType: "Receipt",
    domain: domainOf(chainId, book),
    message: toJson(r),
  };
}

export function toJson(r: Receipt): ReceiptJson {
  return { ...r, taskId: r.taskId.toString(), computeUnits: r.computeUnits.toString(), cost: r.cost.toString() };
}

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const DEC = /^\d{1,78}$/;

/** Parses a receipt from JSON; throws a plain sentence when a field is missing or malformed. */
export function fromJson(j: unknown): Receipt {
  const o = (j ?? {}) as Record<string, unknown>;
  const need = (k: string, ok: boolean) => {
    if (!ok) throw new Error(`Receipt field "${k}" is missing or malformed.`);
  };
  need("taskId", typeof o.taskId === "string" ? DEC.test(o.taskId) : typeof o.taskId === "number" && Number.isSafeInteger(o.taskId));
  need("attempt", Number.isInteger(o.attempt) && (o.attempt as number) > 0 && (o.attempt as number) < 2 ** 32);
  need("scriptHash", typeof o.scriptHash === "string" && HEX32.test(o.scriptHash));
  need("inputHash", typeof o.inputHash === "string" && HEX32.test(o.inputHash));
  need("computeUnits", typeof o.computeUnits === "string" ? DEC.test(o.computeUnits) : Number.isSafeInteger(o.computeUnits));
  need("cost", typeof o.cost === "string" ? DEC.test(o.cost) : Number.isSafeInteger(o.cost));
  need("status", Number.isInteger(o.status) && (o.status as number) >= 0 && (o.status as number) < 256);
  need("outputHash", typeof o.outputHash === "string" && HEX32.test(o.outputHash));
  need("durationMs", Number.isInteger(o.durationMs) && (o.durationMs as number) >= 0 && (o.durationMs as number) < 2 ** 32);
  need("runner", typeof o.runner === "string" && ADDR.test(o.runner));
  return {
    taskId: BigInt(o.taskId as string),
    attempt: o.attempt as number,
    scriptHash: o.scriptHash as Hex,
    inputHash: o.inputHash as Hex,
    computeUnits: BigInt(o.computeUnits as string),
    cost: BigInt(o.cost as string),
    status: o.status as number,
    outputHash: o.outputHash as Hex,
    durationMs: o.durationMs as number,
    runner: o.runner as Hex,
  };
}

/** Parses a whole receipt file. */
export function parseReceiptFile(text: string): ReceiptFile {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error("That is not JSON. Paste the receipt file exactly as it was downloaded.");
  }
  const o = (j ?? {}) as Record<string, unknown>;
  if (o.kind !== "retriq-receipt") throw new Error('Not a receipt file (expected "kind": "retriq-receipt").');
  if (!Number.isInteger(o.chainId)) throw new Error("chainId is missing.");
  if (typeof o.book !== "string" || !ADDR.test(o.book)) throw new Error("book (the RetriqReceiptBook address) is missing.");
  if (typeof o.signature !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(o.signature)) throw new Error("signature must be 65 bytes of hex.");
  const receipt = toJson(fromJson(o.receipt));
  return { kind: "retriq-receipt", version: 1, chainId: o.chainId as number, book: o.book as Hex, receipt, signature: o.signature as Hex, ...(typeof o.output === "string" ? { output: o.output } : {}) };
}

export const STATUS_WORDS: Record<number, string> = { 1: "Succeeded", 2: "Failed", 3: "Halted" };
export const STATE_WORDS: Record<number, string> = { 0: "Unknown", 1: "Open", 2: "Succeeded", 3: "Exhausted", 4: "Closed" };

/** Plain words for RetriqReceiptBook's reason bits (checkReceipt). */
export const RECEIPT_REASONS: [number, string][] = [
  [0, "no such task"],
  [1, "the task is not open"],
  [2, "the task's deadline has passed"],
  [3, "the receipt names another task"],
  [4, "the attempt number is not the next one"],
  [5, "the script hash differs from the task's"],
  [6, "the input hash differs from the task's"],
  [7, "the runner differs from the task's runner"],
  [8, "more compute units than this attempt's allowance"],
  [9, "zero compute units"],
  [10, "cost is not compute units times the task's price"],
  [11, "unknown status"],
  [12, "marked halted without using the whole allowance"],
  [13, "the signature is not the task runner's"],
];

/** Plain words for openTask's reason bits (checkOpen). */
export const OPEN_REASONS: [number, string][] = [
  [0, "no runner address"],
  [1, "script is empty or over 12,288 bytes"],
  [2, "input is over 4,096 bytes"],
  [3, "budget must be 1 to 10,000,000 CU"],
  [4, "per-attempt cap must be 1 CU up to the budget"],
  [5, "attempts must be 1 to 16"],
  [6, "deadline must be 10 minutes to 30 days away"],
  [7, "price per CU above the cap"],
  [8, "the HYPE sent must equal budget x price"],
];

export function reasonWords(bits: bigint, table: [number, string][]): string[] {
  return table.filter(([b]) => (bits >> BigInt(b)) & 1n).map(([, w]) => w);
}
