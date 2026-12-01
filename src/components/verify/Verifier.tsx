"use client";

import { useState } from "react";
import type { Hex } from "viem";
import { CHAIN, shortAddress } from "@/config/brand";
import { CONTRACTS, bookLive } from "@/config/contracts";
import { ShieldIcon } from "@/components/site/Icons";
import { runInBrowser } from "@/lib/run/browser";
import { digestOf, fromJson, hashText, parseReceiptFile, signerOf, STATUS_WORDS, type ReceiptFile } from "@/lib/run/receipt";

/*
 * Receipt verifier. Three independent checks, each shown as passed, failed or not available (never guessed):
 *   1. Signature: recover the EIP-712 signer from the receipt and its signature.
 *   2. Chain record: the task's runner on the book equals that signer, and the attempt recorded there has the same digest.
 *   3. Re-run: the task's published script runs again in this browser with the task's budget; compute units, status and
 *      output hash of that attempt must equal the receipt's. (If the file carries the output document, its hash is checked.)
 */

type Check = { name: string; state: "pass" | "fail" | "na"; detail: string };

export function Verifier() {
  const [text, setText] = useState("");
  const [taskId, setTaskId] = useState("");
  const [attempt, setAttempt] = useState("");
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verifyFile(file: ReceiptFile) {
    const out: Check[] = [];
    const r = fromJson(file.receipt);
    const digest = digestOf(r, file.chainId, file.book);
    let signer: Hex | null = null;
    try {
      signer = await signerOf(r, file.signature, file.chainId, file.book);
      const same = signer.toLowerCase() === r.runner.toLowerCase();
      out.push({ name: "Signature", state: same ? "pass" : "fail", detail: same ? `Signed by the runner named in the receipt, ${shortAddress(signer)}. Digest ${digest.slice(0, 18)}…` : `Signed by ${signer}, but the receipt names runner ${r.runner}.` });
    } catch {
      out.push({ name: "Signature", state: "fail", detail: "The signature does not recover to any address." });
    }
    if (file.output !== undefined) {
      const ok = hashText(file.output) === r.outputHash;
      out.push({ name: "Output document", state: ok ? "pass" : "fail", detail: ok ? "The output carried in the file hashes to the receipt's output hash." : "The output carried in the file does NOT hash to the receipt's output hash." });
    }
    if (file.chainId !== CHAIN.id || !bookLive() || file.book.toLowerCase() !== CONTRACTS.book.toLowerCase()) {
      out.push({ name: "Chain record", state: "na", detail: !bookLive() ? "RetriqReceiptBook is not deployed yet, so there is no record to compare." : `This receipt is for book ${file.book} on chain ${file.chainId}; this site reads ${CONTRACTS.book} on ${CHAIN.id}.` });
      out.push({ name: "Re-run", state: "na", detail: "Needs the task's published script from the book this site reads." });
      return out;
    }
    const res = await fetch(`/api/task/${r.taskId}`, { cache: "no-store" });
    const v = (await res.json()) as {
      error?: string;
      task?: { runner: Hex; budgetUnits: number; maxUnitsPerAttempt: number; maxAttempts: number; scriptHash: Hex; inputHash: Hex };
      attempts?: { attempt: number; digest: Hex; contested: boolean }[];
      source?: { script: string; input: string } | null;
    };
    if (!res.ok || !v.task) {
      out.push({ name: "Chain record", state: "fail", detail: v.error ?? `Task ${r.taskId} was not found on ${CHAIN.name}.` });
      return out;
    }
    const rec = v.attempts?.find((a) => a.attempt === r.attempt);
    const runnerOk = v.task.runner.toLowerCase() === r.runner.toLowerCase();
    if (!runnerOk) out.push({ name: "Chain record", state: "fail", detail: `The task's runner on chain is ${v.task.runner}, not ${r.runner}.` });
    else if (!rec) out.push({ name: "Chain record", state: "na", detail: `Attempt ${r.attempt} is not recorded on chain yet (the receipt may still be submitted).` });
    else out.push({ name: "Chain record", state: rec.digest === digest ? "pass" : "fail", detail: rec.digest === digest ? `Attempt ${r.attempt} on chain has this exact digest${rec.contested ? " (the developer contested it)" : ""}.` : `Attempt ${r.attempt} on chain has another digest (${rec.digest.slice(0, 18)}…).` });
    if (!v.source) {
      out.push({ name: "Re-run", state: "na", detail: "The published script could not be read right now." });
      return out;
    }
    const run = await runInBrowser({ script: v.source.script, input: v.source.input, scriptHash: hashText(v.source.script), inputHash: hashText(v.source.input), budgetUnits: v.task.budgetUnits, maxUnitsPerAttempt: v.task.maxUnitsPerAttempt, maxAttempts: v.task.maxAttempts });
    const mine = run.attempts.find((a) => a.attempt === r.attempt);
    if (!mine) out.push({ name: "Re-run", state: "fail", detail: `Running the published script never reaches attempt ${r.attempt} (it stops after ${run.attempts.length}).` });
    else {
      const diffs = [String(mine.units) !== r.computeUnits.toString() ? `compute units ${mine.units} here vs ${r.computeUnits}` : "", mine.status !== r.status ? `status ${STATUS_WORDS[mine.status]} here vs ${STATUS_WORDS[r.status] ?? r.status}` : "", hashText(mine.outputText) !== r.outputHash ? "output hash differs" : ""].filter(Boolean);
      out.push({ name: "Re-run", state: diffs.length ? "fail" : "pass", detail: diffs.length ? `Ran here and got: ${diffs.join("; ")}.` : `Ran here: attempt ${r.attempt} ${STATUS_WORDS[mine.status]}, ${mine.units} CU, same output hash.` });
    }
    return out;
  }

  async function go() {
    setBusy(true);
    setError(null);
    setChecks(null);
    try {
      let file: ReceiptFile;
      if (text.trim()) file = parseReceiptFile(text);
      else {
        // Build the receipt from the chain record itself (no signature to check then).
        if (!bookLive()) throw new Error("RetriqReceiptBook is not deployed yet: paste a receipt file instead.");
        const n = Number(taskId);
        const k = Number(attempt);
        if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(k) || k < 1) throw new Error("Paste a receipt file, or give a task id and an attempt number.");
        const res = await fetch(`/api/task/${n}`, { cache: "no-store" });
        const v = (await res.json()) as { error?: string; task?: { runner: Hex; scriptHash: Hex; inputHash: Hex }; attempts?: { attempt: number; computeUnits: number; cost: string; status: number; outputHash: Hex; durationMs: number; digest: Hex }[] };
        if (!res.ok || !v.task) throw new Error(v.error ?? "Task not found.");
        const a = v.attempts?.find((x) => x.attempt === k);
        if (!a) throw new Error(`Attempt ${k} of task ${n} is not recorded.`);
        const r = { taskId: BigInt(n), attempt: k, scriptHash: v.task.scriptHash, inputHash: v.task.inputHash, computeUnits: BigInt(a.computeUnits), cost: BigInt(a.cost), status: a.status, outputHash: a.outputHash, durationMs: a.durationMs, runner: v.task.runner };
        const same = digestOf(r, CHAIN.id, CONTRACTS.book as Hex) === a.digest;
        const rest = await verifyFile({ kind: "retriq-receipt", version: 1, chainId: CHAIN.id, book: CONTRACTS.book as Hex, receipt: { ...r, taskId: String(n), computeUnits: String(a.computeUnits), cost: a.cost }, signature: `0x${"00".repeat(65)}` });
        setChecks([{ name: "Signature", state: "na", detail: `The book checked the runner's signature when it recorded the attempt (the signature itself is in the transaction's calldata). Rebuilt digest ${same ? "matches" : "does NOT match"} the stored one.` }, ...rest.filter((c) => c.name !== "Signature")]);
        return;
      }
      setChecks(await verifyFile(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid-app">
      <section className="card">
        <h2 className="h3">A receipt file</h2>
        <p className="muted" style={{ fontSize: 13 }}>Paste a receipt saved from the run console (JSON with kind &quot;retriq-receipt&quot;).</p>
        <textarea className="textarea" rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"kind":"retriq-receipt","version":1,"chainId":99901,…}' data-testid="receipt-text" />
        <p className="muted" style={{ fontSize: 13, margin: "14px 0 6px" }}>Or read a recorded attempt straight from the book:</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label className="field-l" style={{ flex: "1 1 120px" }}>
            Task id
            <input className="input mono" value={taskId} onChange={(e) => setTaskId(e.target.value)} inputMode="numeric" data-testid="verify-task" />
          </label>
          <label className="field-l" style={{ flex: "1 1 120px" }}>
            Attempt
            <input className="input mono" value={attempt} onChange={(e) => setAttempt(e.target.value)} inputMode="numeric" data-testid="verify-attempt" />
          </label>
        </div>
        <div style={{ marginTop: 14 }}>
          <button type="button" className="btn dark sm" onClick={go} disabled={busy} data-testid="verify-go">
            {busy ? "Checking…" : "Verify"}
            <span className="ic">
              <ShieldIcon size={13} />
            </span>
          </button>
        </div>
        {error ? (
          <p className="note bad" style={{ marginTop: 12 }}>
            {error}
          </p>
        ) : null}
      </section>
      <section className="card" aria-live="polite">
        <h2 className="h3">Result</h2>
        {!checks ? (
          <p className="muted" style={{ fontSize: 14 }}>Three checks: the signature, the record in RetriqReceiptBook, and a re-run of the published script in this browser. Each says passed, failed, or not available, with the reason.</p>
        ) : (
          <div data-testid="verify-result">
            {checks.map((c) => (
              <div key={c.name} className="attempt" style={{ gridTemplateColumns: "auto minmax(0,1fr)" }}>
                <span className={`badge ${c.state === "pass" ? "good" : c.state === "fail" ? "bad" : ""}`}>{c.state === "pass" ? "Match" : c.state === "fail" ? "Mismatch" : "Not available"}</span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontWeight: 600 }}>{c.name}</strong>
                  <p style={{ margin: "4px 0 0", fontSize: 13.5 }}>{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
