"use client";

import { useCallback, useEffect, useState } from "react";
import type { Hex } from "viem";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { PlayIcon } from "@/components/site/Icons";
import { explain, waitForReceipt } from "@/lib/client";
import { runInBrowser } from "@/lib/run/browser";
import { STATE_WORDS, STATUS_WORDS, hashText } from "@/lib/run/receipt";
import { encodeClose, encodeContest, encodeSettle, encodeWithdraw, weiToHype } from "@/lib/run/tx";
import type { AttemptResult } from "@/lib/run/meter.mjs";

type View = {
  task: {
    id: number;
    developer: Hex;
    runner: Hex;
    budgetUnits: number;
    unitsUsed: number;
    maxUnitsPerAttempt: number;
    maxAttempts: number;
    attempts: number;
    finalAttempt: number;
    state: number;
    pricePerUnit: string;
    escrow: string;
    deadline: number;
    openedAt: number;
    meterVersion: number;
    scriptHash: Hex;
    inputHash: Hex;
  };
  attempts: { attempt: number; computeUnits: number; status: number; contested: boolean; durationMs: number; recordedAt: number; cost: string; outputHash: Hex; digest: Hex; tx: Hex | null }[];
  nextAllowance: number;
  owedDeveloper: string;
  owedRunner: string;
  source: { script: string; input: string; tx: Hex; block: number } | null;
  events: { kind: string; tx: Hex; block: number; detail: string }[];
};

export function TaskReport({ id }: { id: number }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rerun, setRerun] = useState<AttemptResult[] | null>(null);
  const [rerunning, setRerunning] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "good" | "bad" | ""; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [contestAttempt, setContestAttempt] = useState("1");

  const load = useCallback(() => {
    if (document.visibilityState === "hidden") return;
    fetch(`/api/task/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
        setV(j as View);
        setErr(null);
      })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  useEffect(() => {
    if (!bookLive()) return;
    load();
    const t = window.setInterval(load, 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  if (!bookLive()) return <p className="note">RetriqReceiptBook is not deployed yet, so there are no tasks to show. The run console works without it.</p>;
  if (err && !v) return <p className="note bad" data-testid="task-error">{err}</p>;
  if (!v) return <p className="muted">Reading task {id} from {CHAIN.name}…</p>;

  const t = v.task;
  const me = wallet.address?.toLowerCase() ?? "";
  const isDev = me === t.developer.toLowerCase();
  const owedMe = me === t.developer.toLowerCase() ? v.owedDeveloper : me === t.runner.toLowerCase() ? v.owedRunner : "0";
  const nowSec = Math.floor(Date.now() / 1000);

  async function doRerun() {
    if (!v?.source) return;
    setRerunning(true);
    try {
      const r = await runInBrowser({ script: v.source.script, input: v.source.input, scriptHash: hashText(v.source.script), inputHash: hashText(v.source.input), budgetUnits: t.budgetUnits, maxUnitsPerAttempt: t.maxUnitsPerAttempt, maxAttempts: t.maxAttempts });
      setRerun(r.attempts);
    } catch (e) {
      setMsg({ kind: "bad", text: (e as Error).message });
    } finally {
      setRerunning(false);
    }
  }

  async function send(label: string, data: Hex) {
    setBusy(label);
    setMsg(null);
    try {
      const hash = (await wallet.sendTransaction({ to: CONTRACTS.book, data })) as Hex;
      setMsg({ kind: "", text: "Sent. Waiting for Elysium (if nothing happens within a minute, the wallet may not have broadcast it)." });
      const r = await waitForReceipt(hash);
      setMsg(r.ok ? { kind: "good", text: `${label}: included in block ${r.blockNumber}.` } : { kind: "bad", text: `${label}: included but reverted.` });
      load();
      wallet.refreshBalance();
    } catch (e) {
      setMsg({ kind: "bad", text: explain(e) });
    } finally {
      setBusy(null);
    }
  }

  const hashesMatch = v.source ? hashText(v.source.script) === t.scriptHash && hashText(v.source.input) === t.inputHash : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="grid-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        <div className="card deep">
          <p className="kicker" style={{ margin: 0, color: "var(--mint)" }}>State</p>
          <p style={{ fontSize: 30, margin: "8px 0 0", letterSpacing: "-0.03em" }} data-testid="task-state">
            {STATE_WORDS[t.state]}
          </p>
          <p style={{ margin: "4px 0 0", color: "var(--cloud-dim)", fontSize: 13 }}>{t.finalAttempt ? `Attempt ${t.finalAttempt} produced the final output.` : t.state === 1 ? `Next attempt may use ${v.nextAllowance} CU.` : "No attempt succeeded."}</p>
        </div>
        <div className="card">
          <p className="kicker muted" style={{ margin: 0 }}>Budget</p>
          <p className="mono" style={{ fontSize: 24, margin: "8px 0 6px" }} data-testid="task-units">
            {t.unitsUsed.toLocaleString("en-US")} / {t.budgetUnits.toLocaleString("en-US")} CU
          </p>
          <div className="budget-line">
            <span style={{ width: `${Math.min(100, (t.unitsUsed / t.budgetUnits) * 100)}%` }} />
          </div>
          <p className="muted" style={{ fontSize: 13, margin: "8px 0 0" }}>
            {(t.budgetUnits - t.unitsUsed).toLocaleString("en-US")} CU left · cap {t.maxUnitsPerAttempt} per attempt · {t.attempts} of {t.maxAttempts} attempts
          </p>
        </div>
        <div className="card">
          <p className="kicker muted" style={{ margin: 0 }}>Money</p>
          <p className="mono" style={{ fontSize: 15, margin: "8px 0 0" }}>{t.pricePerUnit === "0" ? "Free task (no escrow)" : `${weiToHype(t.pricePerUnit, 18)} HYPE per CU`}</p>
          <p className="muted" style={{ fontSize: 13, margin: "6px 0 0" }}>
            Escrow held: {weiToHype(t.escrow, 18)} HYPE · owed to developer {weiToHype(v.owedDeveloper, 18)} · owed to runner {weiToHype(v.owedRunner, 18)}
          </p>
        </div>
        <div className="card">
          <p className="kicker muted" style={{ margin: 0 }}>Parties</p>
          <p style={{ fontSize: 13, margin: "8px 0 0" }}>
            Developer{" "}
            <a className="link mono" href={explorerAddress(t.developer)} target="_blank" rel="noreferrer">
              {shortAddress(t.developer)}
            </a>
            <br />
            Runner{" "}
            <a className="link mono" href={explorerAddress(t.runner)} target="_blank" rel="noreferrer">
              {shortAddress(t.runner)}
            </a>
            <br />
            Deadline {new Date(t.deadline * 1000).toUTCString()}
            <br />
            Meter v{t.meterVersion}
          </p>
        </div>
      </div>

      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <h2 className="h3">Attempts and receipts</h2>
          <button type="button" className="btn dark sm" onClick={doRerun} disabled={rerunning || !v.source} data-testid="rerun">
            {rerunning ? "Running here…" : "Run the published script again here"}
            <span className="ic">
              <PlayIcon size={12} />
            </span>
          </button>
        </div>
        {v.attempts.length === 0 ? (
          <p className="muted">No receipt recorded yet.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="tbl" data-testid="attempts-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Status</th>
                  <th>CU</th>
                  <th>Cost</th>
                  <th>Duration</th>
                  <th>Output hash</th>
                  <th>Receipt digest</th>
                  <th>Tx</th>
                  {rerun ? <th>Re-run here</th> : null}
                </tr>
              </thead>
              <tbody>
                {v.attempts.map((a) => {
                  const mine = rerun?.find((x) => x.attempt === a.attempt);
                  const same = mine ? mine.units === a.computeUnits && mine.status === a.status && hashText(mine.outputText) === a.outputHash : null;
                  return (
                    <tr key={a.attempt} className={t.finalAttempt === a.attempt ? "final" : ""}>
                      <td className="mono">{a.attempt}</td>
                      <td>
                        {STATUS_WORDS[a.status]}
                        {t.finalAttempt === a.attempt ? <span className="badge good" style={{ marginLeft: 6 }}>final</span> : null}
                        {a.contested ? <span className="badge bad" style={{ marginLeft: 6 }}>contested</span> : null}
                      </td>
                      <td className="mono">{a.computeUnits}</td>
                      <td className="mono">{a.cost === "0" ? "0" : `${weiToHype(a.cost, 18)} HYPE`}</td>
                      <td className="mono">{a.durationMs} ms</td>
                      <td className="mono" title={a.outputHash}>{a.outputHash.slice(0, 12)}…</td>
                      <td className="mono" title={a.digest}>{a.digest.slice(0, 12)}…</td>
                      <td>
                        {a.tx ? (
                          <a className="link" href={explorerTx(a.tx)} target="_blank" rel="noreferrer">
                            tx
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      {rerun ? <td>{same === null ? "not reached" : same ? <span className="badge good">match</span> : <span className="badge bad">differs</span>}</td> : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rerun ? (
          <p className="note" style={{ marginTop: 10 }} data-testid="rerun-summary">
            Your browser ran the published script with the task&apos;s budget: {rerun.map((a) => `#${a.attempt} ${STATUS_WORDS[a.status]} ${a.units} CU`).join(", ")}. Compute units, status and output hash are compared with each recorded receipt; durations are wall time and are not compared.
          </p>
        ) : null}
      </section>

      <div className="grid-2">
        <section className="card">
          <h2 className="h3">Published script</h2>
          {v.source ? (
            <>
              <p className="muted" style={{ fontSize: 13 }}>
                From the TaskSource event in{" "}
                <a className="link" href={explorerTx(v.source.tx)} target="_blank" rel="noreferrer">
                  the opening transaction
                </a>{" "}
                · hashes {hashesMatch ? "match the task" : "DO NOT match the task"}
              </p>
              <pre className="codeblock">{v.source.script}</pre>
              <p className="kicker muted" style={{ margin: "10px 0 0" }}>Input</p>
              <pre className="codeblock">{v.source.input || "(empty)"}</pre>
            </>
          ) : (
            <p className="muted">The TaskSource event could not be read right now.</p>
          )}
        </section>
        <section className="card">
          <h2 className="h3">Actions</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Developer: close early (the runner keeps a 15 minute grace to record work it already did) and contest an attempt (a public note, no funds move). Anyone: settle after the deadline. Each address withdraws what it is owed.
          </p>
          {!wallet.address ? (
            <button type="button" className="btn sm outline plain" onClick={open}>
              Connect a wallet
            </button>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn sm outline plain" disabled={!isDev || t.state !== 1 || busy !== null} onClick={() => send("Close", encodeClose(BigInt(id)))}>
                  Close task
                </button>
                <button type="button" className="btn sm outline plain" disabled={t.state !== 1 || nowSec <= t.deadline || busy !== null} onClick={() => send("Settle", encodeSettle(BigInt(id)))}>
                  Settle after deadline
                </button>
                <button type="button" className="btn sm outline plain" disabled={owedMe === "0" || busy !== null} onClick={() => send("Withdraw", encodeWithdraw())}>
                  Withdraw {weiToHype(owedMe, 18)} HYPE
                </button>
              </div>
              {isDev && v.attempts.length ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                  <label className="field-l" style={{ width: 90 }}>
                    Attempt
                    <input className="input mono" value={contestAttempt} onChange={(e) => setContestAttempt(e.target.value)} />
                  </label>
                  <label className="field-l" style={{ flex: "1 1 200px" }}>
                    Note (280 bytes)
                    <input className="input" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder="Re-run gave other compute units" />
                  </label>
                  <button type="button" className="btn sm outline plain" disabled={!note || busy !== null} onClick={() => send("Contest", encodeContest(BigInt(id), Number(contestAttempt), note))}>
                    Contest
                  </button>
                </div>
              ) : null}
            </div>
          )}
          {msg ? (
            <p className={`note ${msg.kind}`} style={{ marginTop: 10 }}>
              {msg.text}
            </p>
          ) : null}
          <h3 className="kicker muted" style={{ margin: "18px 0 8px" }}>Events</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
            {v.events.map((e, i) => (
              <li key={i}>
                {e.kind} · {e.detail} · block {e.block}{" "}
                <a className="link" href={explorerTx(e.tx)} target="_blank" rel="noreferrer">
                  tx
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
