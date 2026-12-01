import type { Store } from "@/lib/server/store";
import { aggregateKey } from "@/lib/netkey";
import { spend } from "@/lib/ratelimit";

/*
 * Admission for the hosted runner (POST /api/run), the only CPU-heavy route. Every request must pass ALL of:
 *   - per network:   RUN_LIMITS.perKey runs a minute for the caller's key (IPv4 address / IPv6 /64)
 *   - per aggregate: RUN_LIMITS.perAggregate a minute for its /24 (IPv4) or /48 (IPv6), so one block of addresses
 *                    cannot fan out across many IPs
 *   - site-wide:     RUN_LIMITS.site a minute for all callers together, always (even when forwarded headers are trusted)
 *   - concurrency:   at most RUN_LIMITS.concurrent runs at once in this server instance; the rest get 429 at once
 * Then the route only executes a task that exists on chain, is open, names this runner and fits its budget cap
 * (src/lib/server/runner.ts), and each run has hard caps: compute units (budget), a 25 s wall clock, 32 MiB memory and a
 * 512 KiB stack per attempt.
 */

export const RUN_LIMITS = { perKey: 4, perAggregate: 12, site: 40, windowSec: 60, concurrent: 2 };

let active = 0;
export const activeRuns = () => active;

export type Admission = { ok: true; release: () => void } | { ok: false; status: 429; reason: string };

export async function admitRun(store: Store | null, key: string, limits = RUN_LIMITS): Promise<Admission> {
  if (active >= limits.concurrent) return { ok: false, status: 429, reason: "The runner is busy with other tasks. Try again in a few seconds." };
  if (!(await spend(store, "run", key, 1, limits.perKey, limits.windowSec))) return { ok: false, status: 429, reason: "Too many runs from your network. Wait a minute." };
  const agg = aggregateKey(key);
  if (agg && !(await spend(store, "run:agg", agg, 1, limits.perAggregate, limits.windowSec))) return { ok: false, status: 429, reason: "Too many runs from your network block. Wait a minute." };
  if (!(await spend(store, "run:site", "all", 1, limits.site, limits.windowSec))) return { ok: false, status: 429, reason: "The runner has reached its limit for this minute. Try again shortly." };
  // Re-check after the awaits: another request may have taken the last slot meanwhile.
  if (active >= limits.concurrent) return { ok: false, status: 429, reason: "The runner is busy with other tasks. Try again in a few seconds." };
  active++;
  let released = false;
  return {
    ok: true,
    release: () => {
      if (released) return;
      released = true;
      active--;
    },
  };
}
