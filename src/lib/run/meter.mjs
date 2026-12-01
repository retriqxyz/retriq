// Metering rules, version 1. The same file runs in the browser (a Web Worker), on the server (the hosted runner) and in
// examples/runner.mjs, so every place that runs a task counts compute units the same way and a receipt can be checked by
// running the published script again.
//
// Engine: QuickJS compiled to WebAssembly (quickjs-emscripten 0.32.0, the @jitl/quickjs-wasmfile-release-sync build). QuickJS calls an interrupt
// handler at a fixed rhythm while bytecode runs (about once per 5,000 loop iterations or calls). One compute unit (CU) is
// one such call. The count depends only on the script, its input and the attempt, never on the machine's speed.
//
// Per attempt:
//   - a fresh runtime and context (32 MiB memory, 512 KiB stack), no network, no file system, no timers;
//   - Math.random is seeded from (script hash, input hash, attempt) and Date is frozen at 2026-01-01T00:00:00Z;
//   - the script is evaluated, then main(input, ctx) is called; ctx = { attempt, maxAttempts, allowance, lastError };
//   - the attempt is HALTED when it would use more than its allowance (it is charged exactly the allowance), FAILED when it
//     throws (charged what it used, at least 1), SUCCEEDED when main returns (charged what it used, at least 1);
//   - its output document is canonical JSON of { status, value | error, log } and the output hash is keccak256 of it.
// Between attempts: the next attempt starts with lastError set to the previous failure; the task stops at the first
// success, when the budget is used up, or after maxAttempts.

export const METER_VERSION = 1;
export const ENGINE = "quickjs-emscripten 0.32.0, @jitl/quickjs-wasmfile-release-sync";
export const FROZEN_CLOCK_MS = 1767225600000;
export const MEMORY_LIMIT = 32 * 1024 * 1024;
export const STACK_LIMIT = 512 * 1024;
export const MAX_OUTPUT_CHARS = 8192;
export const MAX_LOG_LINES = 50;
export const MAX_LOG_CHARS = 200;

export const STATUS = { SUCCEEDED: 1, FAILED: 2, HALTED: 3 };
export const STATUS_NAME = { 1: "Succeeded", 2: "Failed", 3: "Halted" };

/** FNV-1a, 32 bit: the Math.random seed of one attempt. */
export function seedOf(scriptHash, inputHash, attempt) {
  const text = `${String(scriptHash).toLowerCase()}|${String(inputHash).toLowerCase()}|${attempt}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Allowance of the next attempt: the per-attempt cap or what is left, whichever is lower (same as RetriqBudgetMath). */
export function allowanceOf(budgetUnits, unitsUsed, maxUnitsPerAttempt) {
  const left = unitsUsed >= budgetUnits ? 0 : budgetUnits - unitsUsed;
  return left < maxUnitsPerAttempt ? left : maxUnitsPerAttempt;
}

const PRELUDE = (seed) => `(() => {
  const RealDate = Date;
  const fixed = ${FROZEN_CLOCK_MS};
  class FrozenDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(fixed); else super(...a); }
    static now() { return fixed; }
  }
  globalThis.Date = FrozenDate;
  let s = ${seed} | 0;
  Math.random = function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

/** Canonical JSON: object keys sorted, no spaces. Used for the output document. */
export function canonical(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v === undefined ? null : v)).join(",")}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}

function errorText(dumped) {
  if (dumped && typeof dumped === "object") {
    const name = typeof dumped.name === "string" ? dumped.name : "Error";
    const message = typeof dumped.message === "string" ? dumped.message : String(dumped);
    return `${name}: ${message}`.slice(0, 300);
  }
  return String(dumped).slice(0, 300);
}

/**
 * Runs one attempt. `QuickJS` is a QuickJSWASMModule. Returns { status, units, outputText, value, error, log, ms, aborted }.
 * `wallLimitMs` is a safety stop for servers: an attempt stopped by it is `aborted` and must not be signed (wall time is not
 * deterministic).
 */
export function runAttempt(QuickJS, { script, input, attempt, maxAttempts, allowance, lastError, scriptHash, inputHash, wallLimitMs = 0 }) {
  const started = Date.now();
  const rt = QuickJS.newRuntime();
  rt.setMemoryLimit(MEMORY_LIMIT);
  rt.setMaxStackSize(STACK_LIMIT);
  let counting = false;
  let polls = 0;
  let halted = false;
  let aborted = false;
  rt.setInterruptHandler(() => {
    if (wallLimitMs && Date.now() - started > wallLimitMs) {
      aborted = true;
      return true;
    }
    if (!counting) return false;
    polls++;
    if (polls > allowance) {
      halted = true;
      return true;
    }
    return false;
  });
  const vm = rt.newContext();
  const log = [];
  let status;
  let value = null;
  let error = null;
  try {
    const pre = vm.evalCode(PRELUDE(seedOf(scriptHash, inputHash, attempt)), "prelude.js");
    if (pre.error) {
      pre.error.dispose();
      throw new Error("prelude failed");
    }
    pre.value.dispose();
    const logFn = vm.newFunction("log", (...args) => {
      if (log.length >= MAX_LOG_LINES) return;
      const line = args.map((h) => {
        const v = vm.dump(h);
        return typeof v === "string" ? v : JSON.stringify(v);
      }).join(" ");
      log.push(String(line).slice(0, MAX_LOG_CHARS));
    });
    const consoleObj = vm.newObject();
    vm.setProp(consoleObj, "log", logFn);
    vm.setProp(vm.global, "console", consoleObj);
    logFn.dispose();
    consoleObj.dispose();
    const inputHandle = vm.newString(input);
    vm.setProp(vm.global, "__input", inputHandle);
    inputHandle.dispose();
    const ctxJson = vm.newString(JSON.stringify({ attempt, maxAttempts, allowance, lastError: lastError ?? null }));
    vm.setProp(vm.global, "__ctx", ctxJson);
    ctxJson.dispose();

    counting = true;
    const loaded = vm.evalCode(script, "task.js");
    if (loaded.error) {
      error = errorText(vm.dump(loaded.error));
      loaded.error.dispose();
    } else {
      loaded.value.dispose();
      const called = vm.evalCode(
        "(() => { if (typeof main !== 'function') throw new TypeError('the script must define function main(input, ctx)'); const r = main(__input, JSON.parse(__ctx)); if (r && typeof r.then === 'function') throw new TypeError('main must return a value, not a promise'); return JSON.stringify(r === undefined ? null : r); })()",
        "call.js",
      );
      if (called.error) {
        error = errorText(vm.dump(called.error));
        called.error.dispose();
      } else {
        const text = vm.dump(called.value);
        called.value.dispose();
        if (typeof text !== "string" || text.length > MAX_OUTPUT_CHARS) error = `RangeError: the return value is larger than ${MAX_OUTPUT_CHARS} characters as JSON`;
        else value = JSON.parse(text);
      }
    }
    counting = false;
  } finally {
    vm.dispose();
    rt.dispose();
  }
  let units;
  if (halted) {
    status = STATUS.HALTED;
    units = allowance;
    error = `Halted: the attempt reached its allowance of ${allowance} CU`;
    value = null;
  } else if (error !== null) {
    status = STATUS.FAILED;
    units = Math.max(1, polls);
  } else {
    status = STATUS.SUCCEEDED;
    units = Math.max(1, polls);
  }
  const doc = status === STATUS.SUCCEEDED ? { status, value, log } : { status, error, log };
  return { attempt, status, units, value, error, log, outputText: canonical(doc), ms: Date.now() - started, aborted };
}

/**
 * Runs a whole task: attempts until one succeeds, the budget is used up, or maxAttempts. `onAttempt` is called after each
 * attempt (for live progress). Returns the attempts and the totals.
 */
export function runTask(QuickJS, { script, input, scriptHash, inputHash, budgetUnits, maxUnitsPerAttempt, maxAttempts, wallLimitMs = 0, onAttempt }) {
  const attempts = [];
  const t0 = Date.now();
  let used = 0;
  let lastError = null;
  for (let k = 1; k <= maxAttempts; k++) {
    const allowance = allowanceOf(budgetUnits, used, maxUnitsPerAttempt);
    if (allowance <= 0) break;
    // wallLimitMs bounds the whole task, not each attempt.
    const wall = wallLimitMs ? Math.max(1, wallLimitMs - (Date.now() - t0)) : 0;
    const a = runAttempt(QuickJS, { script, input, attempt: k, maxAttempts, allowance, lastError, scriptHash, inputHash, wallLimitMs: wall });
    a.allowance = allowance;
    attempts.push(a);
    if (onAttempt) onAttempt(a);
    if (a.aborted) break;
    used += a.units;
    if (a.status === STATUS.SUCCEEDED) break;
    lastError = a.error;
  }
  const final = attempts.find((a) => a.status === STATUS.SUCCEEDED) ?? null;
  return {
    attempts,
    unitsUsed: used,
    finalAttempt: final ? final.attempt : 0,
    aborted: attempts.some((a) => a.aborted),
    state: final ? "Succeeded" : "Exhausted",
  };
}
