import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { digestOf, signerOf, fromJson, toJson, parseReceiptFile, reasonWords, RECEIPT_REASONS, walletTypedData, type Receipt } from "./receipt";

// The same receipt, book address and chain as contracts/test/RetriqVectors.t.sol, so TS and Solidity agree on the digest.
export const VECTOR_BOOK = "0x000000000000000000000000000000000000b00c" as const;
export const VECTOR: Receipt = {
  taskId: 7n,
  attempt: 3,
  scriptHash: `0x${"11".repeat(32)}`,
  inputHash: `0x${"22".repeat(32)}`,
  computeUnits: 640n,
  cost: 640_000_000_000n,
  status: 1,
  outputHash: `0x${"33".repeat(32)}`,
  durationMs: 1234,
  runner: "0x00000000000000000000000000000000000a11ce",
};
export const VECTOR_DIGEST = "0x20b2398526fabfb68054ac02a122ecc0efdc90043451505ee79d7738d828c657";

test("digest equals the Solidity vector (contracts/test/RetriqVectors.t.sol)", () => {
  assert.equal(digestOf(VECTOR, 99901, VECTOR_BOOK), VECTOR_DIGEST);
});

test("sign and recover round trip; tampering changes the signer", async () => {
  const acct = privateKeyToAccount(`0x${"0a".repeat(32)}`);
  const r = { ...VECTOR, runner: acct.address };
  const td = walletTypedData(r, 99901, VECTOR_BOOK);
  const sig = await acct.signTypedData({ domain: td.domain, types: { Receipt: td.types.Receipt }, primaryType: "Receipt", message: r });
  assert.equal((await signerOf(r, sig, 99901, VECTOR_BOOK)).toLowerCase(), acct.address.toLowerCase());
  assert.notEqual((await signerOf({ ...r, computeUnits: 641n }, sig, 99901, VECTOR_BOOK)).toLowerCase(), acct.address.toLowerCase());
  assert.notEqual((await signerOf(r, sig, 4663, VECTOR_BOOK)).toLowerCase(), acct.address.toLowerCase());
});

test("json round trip and validation", () => {
  assert.deepEqual(fromJson(toJson(VECTOR)), VECTOR);
  assert.throws(() => fromJson({ ...toJson(VECTOR), runner: "0x12" }), /runner/);
  assert.throws(() => fromJson({ ...toJson(VECTOR), attempt: 0 }), /attempt/);
  assert.throws(() => parseReceiptFile("{"), /not JSON/);
  assert.throws(() => parseReceiptFile(JSON.stringify({ kind: "x" })), /Not a receipt/);
});

test("reason words", () => {
  assert.deepEqual(reasonWords((1n << 4n) | (1n << 13n), RECEIPT_REASONS), ["the attempt number is not the next one", "the signature is not the task runner's"]);
});
