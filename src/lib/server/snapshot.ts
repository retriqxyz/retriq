import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { BOOK_ABI } from "@/lib/abi";
import { rpcBatch } from "@/lib/feeds/rpc";

/*
 * Light live facts for every page, read from Elysium: head block and its time, average block time over the last 100,000
 * blocks, gas price, base fees of the last 24 blocks (eth_feeHistory), and, once RetriqReceiptBook is deployed, whether it
 * has code plus its task count and HYPE totals. Elysium has no Chainlink feed, so nothing here is priced in USD.
 */

export type ChainSnapshot = {
  block: number | null;
  time: number | null;
  blockSeconds: number | null;
  gasPriceWei: string | null;
  baseFees: { block: number; wei: string }[];
  book: { address: string; hasCode: boolean; tasks: number | null; totalEscrow: string | null; totalOwed: string | null } | null;
  readAt: number;
};

const SPAN = 100_000;
const enc = (fn: string) => encodeFunctionData({ abi: BOOK_ABI, functionName: fn } as never);
const dec = (fn: string, data: unknown): bigint | null => {
  if (typeof data !== "string" || data.length <= 2) return null;
  try {
    return decodeFunctionResult({ abi: BOOK_ABI, functionName: fn, data: data as Hex } as never) as bigint;
  } catch {
    return null;
  }
};

export async function readSnapshot(): Promise<ChainSnapshot> {
  const head = await rpcBatch<unknown>([{ method: "eth_getBlockByNumber", params: ["latest", false] }]).catch(() => [null]);
  const blk = head[0] as { number?: string; timestamp?: string } | null;
  const n = blk?.number ? Number(BigInt(blk.number)) : null;
  const live = bookLive();
  const calls = [
    { method: "eth_gasPrice", params: [] },
    { method: "eth_getBlockByNumber", params: [`0x${Math.max(0, (n ?? SPAN) - SPAN).toString(16)}`, false] },
    { method: "eth_feeHistory", params: ["0x18", "latest", []] },
    ...(live
      ? [
          { method: "eth_getCode", params: [CONTRACTS.book, "latest"] },
          { method: "eth_call", params: [{ to: CONTRACTS.book, data: enc("taskCount") }, "latest"] },
          { method: "eth_call", params: [{ to: CONTRACTS.book, data: enc("totalEscrow") }, "latest"] },
          { method: "eth_call", params: [{ to: CONTRACTS.book, data: enc("totalOwed") }, "latest"] },
        ]
      : []),
  ];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const time = blk?.timestamp ? Number(BigInt(blk.timestamp)) : null;
  const old = n !== null ? (r[1] as { timestamp?: string } | null) : null;
  const blockSeconds = time !== null && old?.timestamp ? (time - Number(BigInt(old.timestamp))) / SPAN : null;
  const fh = r[2] as { oldestBlock?: string; baseFeePerGas?: string[] } | null;
  const baseFees =
    fh?.oldestBlock && Array.isArray(fh.baseFeePerGas)
      ? fh.baseFeePerGas.slice(0, 24).map((w, i) => ({ block: Number(BigInt(fh.oldestBlock!)) + i, wei: BigInt(w).toString() }))
      : [];
  const has = (x: unknown) => typeof x === "string" && x.length > 2;
  return {
    block: n,
    time,
    blockSeconds,
    gasPriceWei: typeof r[0] === "string" ? BigInt(r[0]).toString() : null,
    baseFees,
    book: live
      ? {
          address: CONTRACTS.book,
          hasCode: has(r[3]),
          tasks: dec("taskCount", r[4]) === null ? null : Number(dec("taskCount", r[4])),
          totalEscrow: dec("totalEscrow", r[5])?.toString() ?? null,
          totalOwed: dec("totalOwed", r[6])?.toString() ?? null,
        }
      : null,
    readAt: Date.now(),
  };
}
