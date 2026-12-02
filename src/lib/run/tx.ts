import { encodeFunctionData, type Hex } from "viem";
import { BOOK_ABI } from "@/lib/abi";
import { fromJson, type ReceiptJson } from "./receipt";

/* Calldata for every write the site offers, used both for the dry run (shown in full) and for the real transaction. */

export type OpenArgs = {
  script: string;
  input: string;
  runner: Hex;
  budgetUnits: number;
  maxUnitsPerAttempt: number;
  maxAttempts: number;
  pricePerUnitWei: bigint;
  deadline: number;
  meterVersion: number;
};

const bytes = (s: string) => `0x${Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("")}` as Hex;

export function encodeOpen(a: OpenArgs) {
  const data = encodeFunctionData({
    abi: BOOK_ABI,
    functionName: "openTask",
    args: [bytes(a.script), bytes(a.input), a.runner, BigInt(a.budgetUnits), BigInt(a.maxUnitsPerAttempt), a.maxAttempts, a.pricePerUnitWei, BigInt(a.deadline), a.meterVersion],
  });
  return { data, value: BigInt(a.budgetUnits) * a.pricePerUnitWei };
}

export function encodeSubmit(taskId: bigint, receipts: ReceiptJson[], signatures: Hex[]) {
  return encodeFunctionData({ abi: BOOK_ABI, functionName: "submitReceipts", args: [taskId, receipts.map(fromJson), signatures] });
}

export function encodeCheckReceipt(taskId: bigint, receipt: ReceiptJson, signature: Hex) {
  return encodeFunctionData({ abi: BOOK_ABI, functionName: "checkReceipt", args: [taskId, fromJson(receipt), signature] });
}

export function encodeCheckOpen(a: OpenArgs, value: bigint) {
  return encodeFunctionData({
    abi: BOOK_ABI,
    functionName: "checkOpen",
    args: [BigInt(new TextEncoder().encode(a.script).length), BigInt(new TextEncoder().encode(a.input).length), a.runner, BigInt(a.budgetUnits), BigInt(a.maxUnitsPerAttempt), a.maxAttempts, a.pricePerUnitWei, BigInt(a.deadline), value],
  });
}

export const encodeClose = (taskId: bigint) => encodeFunctionData({ abi: BOOK_ABI, functionName: "close", args: [taskId] });
export const encodeSettle = (taskId: bigint) => encodeFunctionData({ abi: BOOK_ABI, functionName: "settle", args: [taskId] });
export const encodeWithdraw = () => encodeFunctionData({ abi: BOOK_ABI, functionName: "withdraw", args: [] });
export const encodeContest = (taskId: bigint, attempt: number, note: string) => encodeFunctionData({ abi: BOOK_ABI, functionName: "contest", args: [taskId, attempt, note] });

/** Parses whole HYPE ("0.0000001") into wei; null when malformed. */
export function hypeToWei(text: string): bigint | null {
  const t = text.trim();
  if (!/^\d{0,12}(\.\d{0,18})?$/.test(t) || t === "" || t === ".") return null;
  const [w, f = ""] = t.split(".");
  return BigInt(w || "0") * 10n ** 18n + BigInt((f + "0".repeat(18)).slice(0, 18));
}

export function weiToHype(wei: bigint | string, digits = 8): string {
  const v = BigInt(wei);
  const whole = v / 10n ** 18n;
  const frac = (v % 10n ** 18n).toString().padStart(18, "0").slice(0, digits).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

/* Wallet-free reads used by the live contract check on /run. */
export const encodeTaskCount = () => encodeFunctionData({ abi: BOOK_ABI, functionName: "taskCount", args: [] });
