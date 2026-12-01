/*
 * Starter scripts for a run. Each is real code that really runs in the sandbox; none of them fakes a failure with a coin
 * flip. They fail on early attempts for the reasons scripts written by agents usually do (a strict parser, a search window
 * that is too small, a method that is too slow) and use ctx.attempt / ctx.lastError to change approach on the next try.
 */

export type Example = { id: string; title: string; summary: string; script: string; input: string; budget: number; perAttempt: number; attempts: number };

const LENIENT_CONFIG = `// Reads an agent's config file. Attempt 1 trusts JSON.parse; when that fails the
// next attempt removes comments, then trailing commas, and tries again.
function main(input, ctx) {
  let text = input;
  if (ctx.attempt >= 2) text = text.replace(/\\/\\/[^\\n]*/g, "");
  if (ctx.attempt >= 3) text = text.replace(/,\\s*([}\\]])/g, "$1");
  if (ctx.lastError) console.log("previous attempt:", ctx.lastError);
  const config = JSON.parse(text);
  return { keys: Object.keys(config).sort(), retries: config.retries, model: config.model };
}`;

const LENIENT_INPUT = `{
  // which model the agent calls
  "model": "small-v2",
  "retries": 3,
  "tools": ["search", "fetch",],
}`;

const PRIME_WINDOW = `// Finds the first prime after a large number. Each attempt searches a window
// four times wider than the last; a window with no prime throws.
function isPrime(n) {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}
function main(input, ctx) {
  const start = Number(input);
  const width = 4 ** ctx.attempt;
  for (let n = start + 1; n <= start + width; n++) if (isPrime(n)) return { start, prime: n, window: width };
  throw new Error("no prime in a window of " + width);
}`;

const METHOD = `// Finds k with 7^k mod 1000003 = target (a discrete log).
// Attempt 1 recomputes the power from scratch for every k: correct but far too
// slow, so the meter halts it at its allowance. Attempt 2 sees that and keeps a
// running product instead, which finishes in a few compute units.
function powmod(b, e, m) {
  let r = 1;
  for (let i = 0; i < e; i++) r = (r * b) % m;
  return r;
}
function main(input, ctx) {
  const target = Number(input);
  if (ctx.attempt === 1) {
    for (let k = 0; ; k++) if (powmod(7, k, 1000003) === target) return { k, method: "recompute" };
  }
  console.log("previous attempt:", ctx.lastError);
  let x = 1;
  for (let k = 0; k < 1000003; k++) {
    if (x === target) return { k, method: "running product" };
    x = (x * 7) % 1000003;
  }
  throw new Error("target is not a power of 7");
}`;

const CLEANUP = `// Normalises a list of addresses and drops repeated ones. Succeeds on the first try.
function main(input) {
  const seen = new Set();
  const out = [];
  for (const raw of input.split(/[\\s,]+/)) {
    const a = raw.trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a) || seen.has(a)) continue;
    seen.add(a);
    out.push(a);
  }
  return { count: out.length, addresses: out.sort() };
}`;

const CLEANUP_INPUT = `0xbA876237B0F021A6c6D852d6c26E107997cC5E81, 0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65
0xBA876237B0F021A6C6D852D6C26E107997CC5E81 not-an-address 0xb47c4c8f73f009cc0c0d3f92b388d13e293f0b65`;

export const EXAMPLES: Example[] = [
  { id: "config", title: "Lenient config reader", summary: "Fails twice on a config with comments and trailing commas, then succeeds.", script: LENIENT_CONFIG, input: LENIENT_INPUT, budget: 2_000, perAttempt: 500, attempts: 4 },
  { id: "prime", title: "Growing search window", summary: "Each retry searches a wider window and costs more compute units.", script: PRIME_WINDOW, input: "2147483000", budget: 4_000, perAttempt: 2_000, attempts: 6 },
  { id: "method", title: "Change of method", summary: "Attempt 1 is too slow and is halted at its allowance; attempt 2 switches method and succeeds. The halted attempt stays on the bill.", script: METHOD, input: "802147", budget: 2_000, perAttempt: 800, attempts: 3 },
  { id: "cleanup", title: "Address list cleanup", summary: "Succeeds on the first attempt: one receipt, one cost.", script: CLEANUP, input: CLEANUP_INPUT, budget: 500, perAttempt: 500, attempts: 2 },
];
