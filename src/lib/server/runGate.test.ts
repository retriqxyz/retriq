import { test } from "node:test";
import assert from "node:assert/strict";
import { admitRun, activeRuns } from "./runGate";

const L = { perKey: 2, perAggregate: 3, site: 5, windowSec: 60, concurrent: 2 };

test("per-network limit", async () => {
  const a = await admitRun(null, "n4:10.0.0.1", { ...L, concurrent: 99 });
  const b = await admitRun(null, "n4:10.0.0.1", { ...L, concurrent: 99 });
  const c = await admitRun(null, "n4:10.0.0.1", { ...L, concurrent: 99 });
  assert.ok(a.ok && b.ok);
  assert.equal(c.ok, false);
  if (a.ok) a.release();
  if (b.ok) b.release();
});

test("many IPs in one /24 hit the aggregate limit", async () => {
  const results = [];
  for (let i = 1; i <= 5; i++) {
    const r = await admitRun(null, `n4:10.1.2.${i}`, { ...L, concurrent: 99, site: 99 });
    results.push(r.ok);
    if (r.ok) r.release();
  }
  assert.deepEqual(results, [true, true, true, false, false]);
});

test("many networks hit the site-wide ceiling", async () => {
  const results = [];
  for (let i = 1; i <= 8; i++) {
    const r = await admitRun(null, `n4:172.${i}.0.1`, { ...L, concurrent: 99, site: 4 });
    results.push(r.ok);
    if (r.ok) r.release();
  }
  assert.equal(results.filter(Boolean).length <= 4, true);
  assert.equal(results.at(-1), false);
});

test("concurrent runs are capped and released", async () => {
  const lim = { ...L, perKey: 99, perAggregate: 99, site: 99, concurrent: 2 };
  const a = await admitRun(null, "n4:192.168.9.1", lim);
  const b = await admitRun(null, "n4:192.168.9.2", lim);
  const c = await admitRun(null, "n4:192.168.9.3", lim);
  assert.ok(a.ok && b.ok);
  assert.equal(c.ok, false);
  assert.equal(activeRuns(), 2);
  if (a.ok) {
    a.release();
    a.release(); // idempotent
  }
  assert.equal(activeRuns(), 1);
  const d = await admitRun(null, "n4:192.168.9.4", lim);
  assert.ok(d.ok);
  if (b.ok) b.release();
  if (d.ok) d.release();
  assert.equal(activeRuns(), 0);
});
