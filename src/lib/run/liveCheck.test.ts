import { test } from "node:test";
import assert from "node:assert/strict";
import { readOpenCheck } from "./liveCheck";

test("no runner named: the runner bit is pending, not a refusal", () => {
  assert.deepEqual(readOpenCheck(1n, false), { accepted: true, refusals: [], runnerPending: true });
});

test("no runner named: other reasons are still reported", () => {
  const r = readOpenCheck(1n | (1n << 3n), false);
  assert.equal(r.accepted, false);
  assert.deepEqual(r.refusals, ["budget must be 1 to 10,000,000 CU"]);
});

test("runner named: the runner bit counts as a refusal", () => {
  const r = readOpenCheck(1n, true);
  assert.equal(r.accepted, false);
  assert.deepEqual(r.refusals, ["no runner address"]);
  assert.equal(r.runnerPending, false);
});

test("zero bits: accepted", () => {
  assert.deepEqual(readOpenCheck(0n, true), { accepted: true, refusals: [], runnerPending: false });
});
