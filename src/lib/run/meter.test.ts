import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { keccak256, stringToBytes } from "viem";
import { runTask, runAttempt, allowanceOf, canonical, seedOf, STATUS } from "./meter.mjs";
import { EXAMPLES } from "./examples";

const require = createRequire(import.meta.url);
const { newQuickJSWASMModuleFromVariant } = require("quickjs-emscripten-core");
const variant = require("@jitl/quickjs-wasmfile-release-sync").default;
const enginePromise = newQuickJSWASMModuleFromVariant(variant);

const h = (s: string) => keccak256(stringToBytes(s));
const paramsOf = (e: (typeof EXAMPLES)[number]) => ({ script: e.script, input: e.input, scriptHash: h(e.script), inputHash: h(e.input), budgetUnits: e.budget, maxUnitsPerAttempt: e.perAttempt, maxAttempts: e.attempts });

test("allowance matches RetriqBudgetMath", () => {
  assert.equal(allowanceOf(1000, 0, 400), 400);
  assert.equal(allowanceOf(1000, 800, 400), 200);
  assert.equal(allowanceOf(1000, 1000, 400), 0);
  assert.equal(allowanceOf(1000, 1200, 400), 0);
});

test("canonical JSON sorts keys and drops undefined", () => {
  assert.equal(canonical({ b: 1, a: [1, { d: 2, c: undefined }] }), '{"a":[1,{"d":2}],"b":1}');
});

test("seed differs per attempt and is stable", () => {
  assert.equal(seedOf("0xAB", "0xcd", 1), seedOf("0xab", "0xCD", 1));
  assert.notEqual(seedOf("0xab", "0xcd", 1), seedOf("0xab", "0xcd", 2));
});

test("every example runs the same twice (deterministic units, status, output)", async () => {
  const QuickJS = await enginePromise;
  for (const e of EXAMPLES) {
    const a = runTask(QuickJS, paramsOf(e));
    const b = runTask(QuickJS, paramsOf(e));
    assert.deepEqual(
      a.attempts.map((x) => [x.status, x.units, x.outputText]),
      b.attempts.map((x) => [x.status, x.units, x.outputText]),
      e.id,
    );
    assert.ok(a.unitsUsed <= e.budget, e.id);
  }
});

test("config example: fails twice then succeeds on attempt 3, failed costs stay", async () => {
  const QuickJS = await enginePromise;
  const r = runTask(QuickJS, paramsOf(EXAMPLES[0]));
  assert.deepEqual(r.attempts.map((a) => a.status), [STATUS.FAILED, STATUS.FAILED, STATUS.SUCCEEDED]);
  assert.equal(r.finalAttempt, 3);
  assert.ok(r.attempts[0].units >= 1 && r.attempts[1].units >= 1);
  assert.deepEqual((r.attempts[2].value as { keys: string[] }).keys, ["model", "retries", "tools"]);
});

test("change-of-method example: attempt 1 halted at exactly its allowance, attempt 2 finds k = 30000", async () => {
  const QuickJS = await enginePromise;
  const e = EXAMPLES.find((x) => x.id === "method")!;
  const r = runTask(QuickJS, paramsOf(e));
  assert.equal(r.attempts[0].status, STATUS.HALTED);
  assert.equal(r.attempts[0].units, e.perAttempt);
  assert.equal(r.attempts[1].status, STATUS.SUCCEEDED);
  assert.equal((r.attempts[1].value as { k: number }).k, 30000);
});

test("budget is a hard stop across attempts", async () => {
  const QuickJS = await enginePromise;
  const r = runTask(QuickJS, { script: "function main(){ while(true){} }", input: "", scriptHash: h("x"), inputHash: h(""), budgetUnits: 250, maxUnitsPerAttempt: 100, maxAttempts: 9 });
  assert.deepEqual(r.attempts.map((a) => a.units), [100, 100, 50]);
  assert.equal(r.unitsUsed, 250);
  assert.equal(r.state, "Exhausted");
});

test("Math.random is seeded and Date is frozen", async () => {
  const QuickJS = await enginePromise;
  const p = { script: "function main(){ return [Math.random(), Date.now(), new Date().toISOString()] }", input: "", attempt: 1, maxAttempts: 1, allowance: 100, lastError: null, scriptHash: h("s"), inputHash: h("") };
  const a = runAttempt(QuickJS, p);
  const b = runAttempt(QuickJS, p);
  assert.equal(a.outputText, b.outputText);
  assert.equal((a.value as unknown[])[2], "2026-01-01T00:00:00.000Z");
});

test("a script cannot catch the halt", async () => {
  const QuickJS = await enginePromise;
  const a = runAttempt(QuickJS, { script: "function main(){ for(;;){ try { while(true){} } catch(e) {} } }", input: "", attempt: 1, maxAttempts: 1, allowance: 30, lastError: null, scriptHash: h("c"), inputHash: h("") });
  assert.equal(a.status, STATUS.HALTED);
  assert.equal(a.units, 30);
});

test("no network or host access inside the sandbox", async () => {
  const QuickJS = await enginePromise;
  const a = runAttempt(QuickJS, { script: "function main(){ return [typeof fetch, typeof require, typeof process, typeof XMLHttpRequest, typeof setTimeout] }", input: "", attempt: 1, maxAttempts: 1, allowance: 100, lastError: null, scriptHash: h("n"), inputHash: h("") });
  assert.deepEqual(a.value, ["undefined", "undefined", "undefined", "undefined", "undefined"]);
});

test("missing main, async main and oversized output fail cleanly", async () => {
  const QuickJS = await enginePromise;
  const base = { input: "", attempt: 1, maxAttempts: 1, allowance: 500, lastError: null, scriptHash: h("m"), inputHash: h("") };
  assert.equal(runAttempt(QuickJS, { ...base, script: "const x = 1" }).status, STATUS.FAILED);
  assert.equal(runAttempt(QuickJS, { ...base, script: "async function main(){ return 1 }" }).status, STATUS.FAILED);
  assert.equal(runAttempt(QuickJS, { ...base, script: "function main(){ return 'x'.repeat(9000) }" }).status, STATUS.FAILED);
  assert.equal(runAttempt(QuickJS, { ...base, script: "function main(){ const a=[]; for(;;) a.push(new Array(1e5).fill(1)) }", allowance: 1e6 }).status, STATUS.FAILED);
});

test("a task-wide wall clock stops a run as aborted (never signed)", async () => {
  const QuickJS = await enginePromise;
  const r = runTask(QuickJS, { script: "function main(){ while(true){} }", input: "", scriptHash: h("w"), inputHash: h(""), budgetUnits: 10_000_000, maxUnitsPerAttempt: 10_000_000, maxAttempts: 16, wallLimitMs: 150 });
  assert.equal(r.aborted, true);
  assert.equal(r.attempts.length, 1);
});
