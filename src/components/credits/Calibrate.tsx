"use client";

import { useEffect, useState } from "react";
import { calibrate } from "@/lib/run/browser";
import { weiToHype, hypeToWei } from "@/lib/run/tx";

/* Live calibration: how long compute units take on this device, and what a budget costs at a chosen price. */
export function Calibrate() {
  const [res, setRes] = useState<{ units: number; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [budget, setBudget] = useState("2000");
  const [price, setPrice] = useState("0.000000001");
  const [runner, setRunner] = useState<{ configured: boolean; minPriceWei?: string; maxUnits?: number; reason?: string } | null>(null);
  useEffect(() => {
    fetch("/api/runner")
      .then((r) => r.json())
      .then(setRunner)
      .catch(() => setRunner(null));
  }, []);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      setRes(await calibrate(2000));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const msPerCu = res ? res.ms / res.units : null;
  const b = Number(budget);
  const p = hypeToWei(price);
  return (
    <div className="grid-2">
      <section className="card">
        <h2 className="h3">Compute units on this device</h2>
        <p className="muted" style={{ fontSize: 13 }}>Runs a busy loop for 2,000 CU in the sandbox and times it. CU count work, not time: the same task costs the same CU on any machine, but takes a different number of seconds.</p>
        <button type="button" className="btn dark sm plain" onClick={go} disabled={busy} data-testid="calibrate">
          {busy ? "Measuring…" : res ? "Measure again" : "Measure now"}
        </button>
        {err ? <p className="note bad">{err}</p> : null}
        {res && msPerCu ? (
          <p className="note" style={{ marginTop: 12 }} data-testid="calibrate-result">
            {res.units.toLocaleString("en-US")} CU took {Math.round(res.ms).toLocaleString("en-US")} ms here: about {msPerCu.toFixed(3)} ms per CU, so 1 second is about {Math.round(1000 / msPerCu).toLocaleString("en-US")} CU on this device.
          </p>
        ) : null}
      </section>
      <section className="card">
        <h2 className="h3">What a budget buys</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label className="field-l" style={{ flex: "1 1 140px" }}>
            Budget (CU)
            <input className="input mono" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </label>
          <label className="field-l" style={{ flex: "1 1 140px" }}>
            Price per CU (HYPE)
            <input className="input mono" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
        </div>
        <p className="note" style={{ marginTop: 12 }}>
          {Number.isInteger(b) && b > 0 && p !== null ? `${b.toLocaleString("en-US")} CU at this price lock ${weiToHype(p * BigInt(b), 18)} HYPE in escrow; unspent CU are refunded when the task ends.` : "Enter a whole budget and a HYPE price."}
          {msPerCu && Number.isInteger(b) && b > 0 ? ` On this device that is about ${((b * msPerCu) / 1000).toFixed(1)} seconds of sandbox time.` : ""}
        </p>
        <p className="muted" style={{ fontSize: 13 }}>
          Hosted runner: {runner === null ? "reading…" : runner.configured ? `lowest price ${weiToHype(runner.minPriceWei ?? "0", 18)} HYPE per CU, budgets up to ${runner.maxUnits?.toLocaleString("en-US")} CU.` : `${runner.reason}.`} Self-run tasks (your wallet as runner) can be free.
        </p>
      </section>
    </div>
  );
}
