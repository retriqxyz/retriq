"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { decodeEventLog, decodeFunctionResult, type Hex } from "viem";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, bookLive } from "@/config/contracts";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { ArrowUpRight, CheckIcon, PlayIcon } from "@/components/site/Icons";
import { BOOK_ABI } from "@/lib/abi";
import { explain, rpcCall, waitForReceipt } from "@/lib/client";
import { EXAMPLES } from "@/lib/run/examples";
import { METER_VERSION, STATUS_NAME, type AttemptResult, type TaskResult } from "@/lib/run/meter.mjs";
import { RECEIPT_REASONS, OPEN_REASONS, hashText, reasonWords, toJson, walletTypedData, digestOf, type Receipt, type ReceiptFile, type ReceiptJson } from "@/lib/run/receipt";
import { runInBrowser } from "@/lib/run/browser";
import { encodeCheckOpen, encodeCheckReceipt, encodeOpen, encodeSubmit, encodeTaskCount, hypeToWei, weiToHype, type OpenArgs } from "@/lib/run/tx";
import { readOpenCheck, type LiveOpenCheck } from "@/lib/run/liveCheck";

type Signed = { receipt: ReceiptJson; signature: Hex; digest: Hex; output: string };
type RunnerInfo = { configured: true; address: Hex; minPriceWei: string; maxUnits: number } | { configured: false; reason: string } | null;

const num = (v: string, min: number, max: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export function RunConsole({ initialExample }: { initialExample?: string }) {
  const wallet = useWallet();
  const { open: openWallet } = useWalletModal();
  const first = EXAMPLES.find((e) => e.id === initialExample) ?? EXAMPLES[0];
  const [exampleId, setExampleId] = useState(first.id);
  const [script, setScript] = useState(first.script);
  const [input, setInput] = useState(first.input);
  const [budget, setBudget] = useState(String(first.budget));
  const [per, setPer] = useState(String(first.perAttempt));
  const [maxAttempts, setMaxAttempts] = useState(String(first.attempts));
  const [price, setPrice] = useState("0");
  const [hours, setHours] = useState("24");
  const [mode, setMode] = useState<"wallet" | "hosted">("wallet");

  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<AttemptResult[]>([]);
  const [run, setRun] = useState<{ key: string; result: TaskResult; scriptHash: Hex; inputHash: Hex } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [runner, setRunner] = useState<RunnerInfo>(null);
  const [task, setTask] = useState<{ id: bigint; key: string; tx: Hex | null; runner: Hex; priceWei: bigint } | null>(null);
  const [existingId, setExistingId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "good" | "bad" | "plain"; text: string } | null>(null);
  const [openCheck, setOpenCheck] = useState<string[] | null>(null);
  const [signed, setSigned] = useState<Signed[]>([]);
  const [recordCheck, setRecordCheck] = useState<string[] | null>(null);
  const [recordTx, setRecordTx] = useState<Hex | null>(null);

  useEffect(() => {
    fetch("/api/runner")
      .then((r) => r.json())
      .then((v) => setRunner(v as RunnerInfo))
      .catch(() => setRunner({ configured: false, reason: "runner status could not be read" }));
  }, []);

  const pick = (id: string) => {
    const e = EXAMPLES.find((x) => x.id === id);
    if (!e) return;
    setExampleId(id);
    setScript(e.script);
    setInput(e.input);
    setBudget(String(e.budget));
    setPer(String(e.perAttempt));
    setMaxAttempts(String(e.attempts));
  };

  const budgetN = num(budget, 1, 10_000_000);
  const perN = num(per, 1, 10_000_000);
  const attemptsN = num(maxAttempts, 1, 16);
  const hoursN = num(hours, 1, 720);
  const priceWei = hypeToWei(price);
  const scriptBytes = new TextEncoder().encode(script).length;
  const inputBytes = new TextEncoder().encode(input).length;
  const problems: string[] = [];
  if (budgetN === null) problems.push("Budget must be a whole number from 1 to 10,000,000 CU.");
  if (perN === null || (budgetN !== null && perN > budgetN)) problems.push("The per-attempt cap must be 1 CU up to the budget.");
  if (attemptsN === null) problems.push("Attempts must be 1 to 16.");
  if (priceWei === null) problems.push("Price must be a HYPE amount such as 0 or 0.000000001.");
  if (hoursN === null) problems.push("Deadline must be 1 to 720 hours.");
  if (scriptBytes === 0 || scriptBytes > 12_288) problems.push("The script must be 1 to 12,288 bytes.");
  if (inputBytes > 4_096) problems.push("The input must be at most 4,096 bytes.");

  const key = JSON.stringify([script, input, budgetN, perN, attemptsN, price]);
  const runFresh = run && run.key === key ? run : null;
  const costWei = (units: number) => (priceWei ?? 0n) * BigInt(units);

  async function doRun() {
    if (problems.length || budgetN === null || perN === null || attemptsN === null) return;
    setRunning(true);
    setLive([]);
    setRunError(null);
    setSigned([]);
    const scriptHash = hashText(script);
    const inputHash = hashText(input);
    try {
      const result = await runInBrowser({ script, input, scriptHash, inputHash, budgetUnits: budgetN, maxUnitsPerAttempt: perN, maxAttempts: attemptsN }, (a) => setLive((xs) => [...xs, a]));
      setRun({ key, result, scriptHash, inputHash });
      setLive(result.attempts);
    } catch (e) {
      setRunError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  const runnerAddress: Hex | null = mode === "wallet" ? ((wallet.address as Hex | null) ?? null) : runner?.configured ? runner.address : null;
  // The clock is read in the browser only (a server-rendered value would differ from the client's).
  const [nowSec, setNowSec] = useState(0);
  useEffect(() => {
    setNowSec(Math.floor(Date.now() / 1000));
    const t = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const deadline = nowSec + (hoursN ?? 24) * 3600;
  const openArgs: OpenArgs | null =
    budgetN !== null && perN !== null && attemptsN !== null && priceWei !== null
      ? { script, input, runner: runnerAddress ?? "0x0000000000000000000000000000000000000000", budgetUnits: budgetN, maxUnitsPerAttempt: perN, maxAttempts: attemptsN, pricePerUnitWei: priceWei, deadline, meterVersion: METER_VERSION }
      : null;
  const openTx = openArgs ? encodeOpen(openArgs) : null;

  // checkOpen on the deployed book, as a preview of what openTask would say.
  useEffect(() => {
    setOpenCheck(null);
    if (!bookLive() || !openArgs || !openTx || !runnerAddress) return;
    const t = window.setTimeout(() => {
      rpcCall<Hex>("eth_call", [{ to: CONTRACTS.book, data: encodeCheckOpen(openArgs, openTx.value) }, "latest"])
        .then((r) => setOpenCheck(reasonWords(decodeFunctionResult({ abi: BOOK_ABI, functionName: "checkOpen", data: r }) as bigint, OPEN_REASONS)))
        .catch(() => setOpenCheck(null));
    }, 500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTx?.data, runnerAddress]);

  // After a run in this browser: ask the live book, without a wallet, whether it would accept these settings and how many
  // tasks it holds. Two eth_calls and one block number; nothing is signed or sent.
  const [liveCheck, setLiveCheck] = useState<{ open: LiveOpenCheck; tasks: bigint; block: number } | "failed" | "loading" | null>(null);
  useEffect(() => {
    setLiveCheck(null);
    if (!bookLive() || !runFresh || !openArgs || !openTx || !nowSec) return;
    setLiveCheck("loading");
    let gone = false;
    Promise.all([
      rpcCall<Hex>("eth_call", [{ to: CONTRACTS.book, data: encodeCheckOpen(openArgs, openTx.value) }, "latest"]),
      rpcCall<Hex>("eth_call", [{ to: CONTRACTS.book, data: encodeTaskCount() }, "latest"]),
      rpcCall<Hex>("eth_blockNumber", []),
    ])
      .then(([check, count, block]) => {
        if (gone) return;
        const bits = decodeFunctionResult({ abi: BOOK_ABI, functionName: "checkOpen", data: check }) as bigint;
        const tasks = decodeFunctionResult({ abi: BOOK_ABI, functionName: "taskCount", data: count }) as bigint;
        setLiveCheck({ open: readOpenCheck(bits, !!runnerAddress), tasks, block: Number(BigInt(block)) });
      })
      .catch(() => !gone && setLiveCheck("failed"));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runFresh?.key, runFresh?.result, runnerAddress, nowSec > 0]);

  async function openTask() {
    if (!openArgs || !openTx || !runnerAddress) return;
    setBusy("open");
    setMsg(null);
    try {
      const hash = (await wallet.sendTransaction({ to: CONTRACTS.book, data: openTx.data, value: openTx.value })) as Hex;
      setMsg({ kind: "plain", text: "Sent. Waiting for Elysium to include it (if nothing happens within a minute, the wallet may not have broadcast it: check its activity tab)." });
      const r = await waitForReceipt(hash);
      if (!r.ok) throw new Error("The transaction was included but reverted.");
      let id: bigint | null = null;
      for (const l of r.logs) {
        if (l.address.toLowerCase() !== CONTRACTS.book.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: BOOK_ABI, data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] });
          if (ev.eventName === "TaskOpened") id = (ev.args as { taskId: bigint }).taskId;
        } catch {
          // another event
        }
      }
      if (id === null) throw new Error("Included, but no TaskOpened event was found.");
      setTask({ id, key, tx: hash, runner: runnerAddress, priceWei: openArgs.pricePerUnitWei });
      setSigned([]);
      setMsg({ kind: "good", text: `Task ${id} is open on ${CHAIN.name}. Its script and input are now public in the TaskSource event.` });
      wallet.refreshBalance();
    } catch (e) {
      setMsg({ kind: "bad", text: explain(e) });
    } finally {
      setBusy(null);
    }
  }

  async function useExisting() {
    const n = Number(existingId);
    if (!Number.isSafeInteger(n) || n < 1) return setMsg({ kind: "bad", text: "Enter a task id (a whole number)." });
    setBusy("load");
    setMsg(null);
    try {
      const res = await fetch(`/api/task/${n}`);
      const v = (await res.json()) as { error?: string; task?: { runner: Hex; pricePerUnit: string; budgetUnits: number; maxUnitsPerAttempt: number; maxAttempts: number; state: number }; source?: { script: string; input: string } | null };
      if (!res.ok || !v.task) throw new Error(v.error ?? "Task not found.");
      if (!v.source) throw new Error("The task's published script could not be read.");
      setScript(v.source.script);
      setInput(v.source.input);
      setBudget(String(v.task.budgetUnits));
      setPer(String(v.task.maxUnitsPerAttempt));
      setMaxAttempts(String(v.task.maxAttempts));
      setPrice(weiToHype(v.task.pricePerUnit, 18));
      const k = JSON.stringify([v.source.script, v.source.input, v.task.budgetUnits, v.task.maxUnitsPerAttempt, v.task.maxAttempts, weiToHype(v.task.pricePerUnit, 18)]);
      setTask({ id: BigInt(n), key: k, tx: null, runner: v.task.runner, priceWei: BigInt(v.task.pricePerUnit) });
      setMode(runner?.configured && runner.address.toLowerCase() === v.task.runner.toLowerCase() ? "hosted" : "wallet");
      setSigned([]);
      setMsg({ kind: "good", text: `Loaded task ${n} from ${CHAIN.name}. Run it here, then sign or fetch its receipts.` });
    } catch (e) {
      setMsg({ kind: "bad", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const taskMatches = task && task.key === key;

  async function recordedCount(id: bigint): Promise<number> {
    const res = await fetch(`/api/task/${id}`, { cache: "no-store" });
    const v = (await res.json()) as { task?: { attempts: number } };
    return v.task?.attempts ?? 0;
  }

  async function signWithWallet() {
    if (!task || !runFresh) return;
    setBusy("sign");
    setMsg(null);
    try {
      if (!wallet.address || wallet.address.toLowerCase() !== task.runner.toLowerCase()) throw new Error(`Task ${task.id} names runner ${task.runner}; connect that wallet to sign its receipts.`);
      const done = await recordedCount(task.id);
      const out: Signed[] = [];
      for (const a of runFresh.result.attempts) {
        if (a.attempt <= done) continue;
        const r: Receipt = { taskId: task.id, attempt: a.attempt, scriptHash: runFresh.scriptHash, inputHash: runFresh.inputHash, computeUnits: BigInt(a.units), cost: BigInt(a.units) * task.priceWei, status: a.status, outputHash: hashText(a.outputText), durationMs: Math.min(a.ms, 2 ** 32 - 1), runner: task.runner };
        const signature = (await wallet.signTypedData(walletTypedData(r, CHAIN.id, CONTRACTS.book as Hex))) as Hex;
        out.push({ receipt: toJson(r), signature, digest: digestOf(r, CHAIN.id, CONTRACTS.book as Hex), output: a.outputText });
        setSigned([...out]);
      }
      if (!out.length) setMsg({ kind: "plain", text: "Every attempt of this run is already recorded." });
      else setMsg({ kind: "good", text: `${out.length} receipt${out.length > 1 ? "s" : ""} signed by your wallet. Record them on ${CHAIN.name} next.` });
    } catch (e) {
      setMsg({ kind: "bad", text: explain(e) });
    } finally {
      setBusy(null);
    }
  }

  async function askHosted() {
    if (!task) return;
    setBusy("hosted");
    setMsg(null);
    try {
      const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ taskId: Number(task.id) }) });
      const v = (await res.json()) as { error?: string; receipts?: Signed[] };
      if (!res.ok || !v.receipts) throw new Error(v.error ?? `Runner answered ${res.status}.`);
      setSigned(v.receipts);
      // Compare with the run in this browser, field by field.
      const mismatch = runFresh
        ? v.receipts.filter((s) => {
            const a = runFresh.result.attempts.find((x) => x.attempt === s.receipt.attempt);
            return !a || String(a.units) !== s.receipt.computeUnits || a.status !== s.receipt.status || hashText(a.outputText) !== s.receipt.outputHash;
          })
        : [];
      setMsg(
        mismatch.length
          ? { kind: "bad", text: `The runner's receipts differ from this browser's run on attempt ${mismatch.map((m) => m.receipt.attempt).join(", ")}. Do not record them; contest them instead.` }
          : { kind: "good", text: `${v.receipts.length} receipt${v.receipts.length === 1 ? "" : "s"} signed by the hosted runner${runFresh ? ", and each matches the run in this browser" : ""}.` },
      );
    } catch (e) {
      setMsg({ kind: "bad", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const submitData = task && signed.length ? encodeSubmit(task.id, signed.map((s) => s.receipt), signed.map((s) => s.signature)) : null;

  useEffect(() => {
    setRecordCheck(null);
    if (!bookLive() || !task || !signed.length) return;
    rpcCall<Hex>("eth_call", [{ to: CONTRACTS.book, data: encodeCheckReceipt(task.id, signed[0].receipt, signed[0].signature) }, "latest"])
      .then((r) => setRecordCheck(reasonWords(decodeFunctionResult({ abi: BOOK_ABI, functionName: "checkReceipt", data: r }) as bigint, RECEIPT_REASONS)))
      .catch(() => setRecordCheck(null));
  }, [task, signed]);

  async function record() {
    if (!task || !submitData) return;
    setBusy("record");
    setMsg(null);
    try {
      const hash = (await wallet.sendTransaction({ to: CONTRACTS.book, data: submitData })) as Hex;
      setMsg({ kind: "plain", text: "Sent. Waiting for Elysium (if nothing happens within a minute, the wallet may not have broadcast it)." });
      const r = await waitForReceipt(hash);
      if (!r.ok) throw new Error("The transaction was included but reverted.");
      setRecordTx(hash);
      setMsg({ kind: "good", text: `Recorded ${signed.length} receipt${signed.length > 1 ? "s" : ""} for task ${task.id}.` });
      wallet.refreshBalance();
    } catch (e) {
      setMsg({ kind: "bad", text: explain(e) });
    } finally {
      setBusy(null);
    }
  }

  function download(s: Signed) {
    const file: ReceiptFile = { kind: "retriq-receipt", version: 1, chainId: CHAIN.id, book: CONTRACTS.book as Hex, receipt: s.receipt, signature: s.signature, output: s.output };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `retriq-task${s.receipt.taskId}-attempt${s.receipt.attempt}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const attemptsShown = running ? live : (runFresh?.result.attempts ?? (run ? [] : live));
  const used = attemptsShown.reduce((s, a) => s + a.units, 0);
  const finalAttempt = runFresh?.result.finalAttempt ?? 0;
  const deployed = bookLive();
  const needWallet = !wallet.address;

  return (
    <div className="grid-app">
      <div className="run-col">
        <section className="card" aria-labelledby="s1" style={{ order: 1 }}>
          <div className="steps-nav">
            <span className="on">1 Script</span>
            <span className={runFresh ? "done" : ""}>2 Run here</span>
            <span className={task ? "done" : ""}>3 Open on {CHAIN.name}</span>
            <span className={signed.length ? "done" : ""}>4 Receipts</span>
            <span className={recordTx ? "done" : ""}>5 Record</span>
          </div>
          <h2 id="s1" className="h3">Script, input and budget</h2>
          <p className="muted" style={{ fontSize: 14, margin: "6px 0 14px" }}>
            JavaScript with a <code className="mono">function main(input, ctx)</code>. <code className="mono">ctx</code> holds the attempt number, the allowance and the previous attempt&apos;s error. No network, timers or files; Math.random is seeded and the clock is frozen, so a run can be repeated exactly.
          </p>
          <div className="chips" role="group" aria-label="Examples">
            {EXAMPLES.map((e) => (
              <button key={e.id} type="button" className={`chip ${exampleId === e.id ? "on" : ""}`} onClick={() => pick(e.id)} data-testid={`example-${e.id}`}>
                {e.title}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 13, margin: "10px 0 0" }}>{EXAMPLES.find((e) => e.id === exampleId)?.summary}</p>
          <label className="field-l" style={{ marginTop: 14 }}>
            Script ({scriptBytes.toLocaleString("en-US")} / 12,288 bytes)
            <textarea className="textarea" rows={12} value={script} onChange={(e) => setScript(e.target.value)} spellCheck={false} data-testid="script" />
          </label>
          <label className="field-l" style={{ marginTop: 12 }}>
            Input, passed to main as a string ({inputBytes.toLocaleString("en-US")} / 4,096 bytes)
            <textarea className="textarea" rows={4} value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} data-testid="input" />
          </label>
          <div className="grid-2" style={{ marginTop: 12, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
            <label className="field-l">
              Budget (CU, whole task)
              <input className="input mono" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} data-testid="budget" />
            </label>
            <label className="field-l">
              Cap per attempt (CU)
              <input className="input mono" inputMode="numeric" value={per} onChange={(e) => setPer(e.target.value)} data-testid="per" />
            </label>
            <label className="field-l">
              Attempts (1 to 16)
              <input className="input mono" inputMode="numeric" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} data-testid="attempts" />
            </label>
            <label className="field-l">
              Price per CU (HYPE)
              <input className="input mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="price" />
            </label>
            <label className="field-l">
              Deadline (hours)
              <input className="input mono" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} />
            </label>
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: "10px 0 0" }}>
            Escrow if you open this task: {priceWei !== null && budgetN !== null ? `${weiToHype(priceWei * BigInt(budgetN), 18)} HYPE` : "—"} (budget x price). Price 0 = a free task, nothing is locked.
          </p>
          {problems.length ? (
            <ul className="note bad" style={{ margin: "12px 0 0", paddingLeft: 26 }}>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="card" aria-labelledby="s3" style={{ order: 3 }}>
          <h2 id="s3" className="h3">Open it on {CHAIN.name}</h2>
          <p className="muted" style={{ fontSize: 14, margin: "6px 0 12px" }}>
            Opening publishes the script and input, fixes the budget and names the one runner whose signed receipts the book will accept.
          </p>
          <div className="chips" role="radiogroup" aria-label="Runner">
            <button type="button" role="radio" aria-checked={mode === "wallet"} className={`chip ${mode === "wallet" ? "on" : ""}`} onClick={() => setMode("wallet")} data-testid="mode-wallet">
              My wallet runs it
            </button>
            <button type="button" role="radio" aria-checked={mode === "hosted"} className={`chip ${mode === "hosted" ? "on" : ""}`} onClick={() => setMode("hosted")} data-testid="mode-hosted">
              Hosted runner
            </button>
          </div>
          <p style={{ fontSize: 13, margin: "10px 0 0" }}>
            {mode === "wallet"
              ? wallet.address
                ? `Runner = your wallet ${shortAddress(wallet.address)}. You run the script here and sign each receipt yourself; anyone can re-run it to check you.`
                : "Runner = your wallet (connect it). You run the script here and sign each receipt yourself."
              : runner === null
                ? "Reading the hosted runner's status…"
                : runner.configured
                  ? `Runner = ${shortAddress(runner.address)}, run by this site. Lowest price ${weiToHype(runner.minPriceWei, 18)} HYPE per CU, budgets up to ${runner.maxUnits.toLocaleString("en-US")} CU.`
                  : `Hosted runner: ${runner.reason}. Use "My wallet runs it" instead.`}
          </p>
          <details style={{ marginTop: 12 }} data-testid="dry-open">
            <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Dry run: the exact openTask transaction</summary>
            {openTx && openArgs ? (
              <div style={{ marginTop: 10 }}>
                <dl className="kv">
                  <dt>to</dt>
                  <dd>{deployed ? CONTRACTS.book : `${CONTRACT_NAME} (not deployed yet)`}</dd>
                  <dt>function</dt>
                  <dd>openTask(bytes,bytes,address,uint64,uint64,uint32,uint128,uint64,uint32)</dd>
                  <dt>runner</dt>
                  <dd>{runnerAddress ?? "not chosen yet (shown as 0x0)"}</dd>
                  <dt>budget / cap / tries</dt>
                  <dd>
                    {openArgs.budgetUnits} / {openArgs.maxUnitsPerAttempt} / {openArgs.maxAttempts}
                  </dd>
                  <dt>pricePerUnit</dt>
                  <dd>{openArgs.pricePerUnitWei.toString()} wei</dd>
                  <dt>deadline</dt>
                  <dd>{nowSec ? `${openArgs.deadline} (${new Date(openArgs.deadline * 1000).toUTCString()})` : "set from this browser's clock"}</dd>
                  <dt>meterVersion</dt>
                  <dd>{openArgs.meterVersion}</dd>
                  <dt>value</dt>
                  <dd>{openTx.value.toString()} wei</dd>
                  <dt>calldata</dt>
                  <dd>{((openTx.data.length - 2) / 2).toLocaleString("en-US")} bytes</dd>
                </dl>
                <pre className="codeblock" style={{ maxHeight: 140 }}>{openTx.data}</pre>
                {openCheck ? <p className={`note ${openCheck.length ? "bad" : "good"}`} style={{ marginTop: 8 }}>{openCheck.length ? `checkOpen would refuse: ${openCheck.join("; ")}.` : "checkOpen on the live book: accepted."}</p> : null}
              </div>
            ) : (
              <p className="muted">Fix the inputs above first.</p>
            )}
          </details>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            {!deployed ? (
              <button type="button" className="btn dark sm" disabled title="RetriqReceiptBook is not deployed yet">
                Open task: not deployed yet
              </button>
            ) : needWallet ? (
              <button type="button" className="btn dark sm" onClick={openWallet}>
                Connect a wallet to open
                <span className="ic">
                  <ArrowUpRight size={13} />
                </span>
              </button>
            ) : (
              <button type="button" className="btn dark sm" disabled={!!problems.length || !runnerAddress || busy !== null || !!openCheck?.length} onClick={openTask} data-testid="open-task">
                {busy === "open" ? "Confirm in wallet…" : "Open task"}
                <span className="ic">
                  <ArrowUpRight size={13} />
                </span>
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "end", marginTop: 14, flexWrap: "wrap" }}>
            <label className="field-l" style={{ flex: "1 1 160px" }}>
              Or continue an open task by id
              <input className="input mono" value={existingId} onChange={(e) => setExistingId(e.target.value)} placeholder="e.g. 1" inputMode="numeric" />
            </label>
            <button type="button" className="btn sm outline plain" disabled={!deployed || busy !== null} onClick={useExisting}>
              {busy === "load" ? "Loading…" : "Load task"}
            </button>
          </div>
          {task ? (
            <p className="note good" style={{ marginTop: 12 }} data-testid="task-open">
              Task {task.id.toString()} · runner {shortAddress(task.runner)}{" "}
              {task.tx ? (
                <a className="link" href={explorerTx(task.tx)} target="_blank" rel="noreferrer">
                  open tx
                </a>
              ) : null}{" "}
              · <Link className="link" href={`/tasks/${task.id}`}>report</Link>
              {!taskMatches ? " · the form no longer matches this task; reload it to sign its receipts" : ""}
            </p>
          ) : null}
        </section>
      </div>

      <div className="run-side run-col">
        <section className="card" aria-labelledby="s2" style={{ order: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 id="s2" className="h3" style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
              {running ? <span className="ring" aria-hidden="true" /> : null} Run in this browser
            </h2>
            <button type="button" className="btn dark sm" onClick={doRun} disabled={running || !!problems.length} data-testid="run-here">
              {running ? "Running…" : runFresh ? "Run again" : "Run attempts"}
              <span className="ic">
                <PlayIcon size={12} />
              </span>
            </button>
          </div>
          <p className="muted" style={{ fontSize: 13, margin: "6px 0 12px" }}>
            Real execution in a Web Worker: QuickJS in WebAssembly, metered in compute units (CU). Free, no wallet, nothing leaves this page.
          </p>
          {budgetN ? (
            <div style={{ marginBottom: 12 }}>
              <div className="budget-line">
                <span style={{ width: `${Math.min(100, (used / budgetN) * 100)}%` }} />
              </div>
              <p className="mono muted" style={{ fontSize: 12, margin: "6px 0 0" }} data-testid="budget-used">
                {used.toLocaleString("en-US")} / {budgetN.toLocaleString("en-US")} CU used{priceWei ? ` · cost ${weiToHype(costWei(used), 18)} HYPE` : ""}
              </p>
            </div>
          ) : null}
          {runError ? <p className="note bad">{runError}</p> : null}
          {!attemptsShown.length && !running ? <p className="muted" style={{ fontSize: 14 }}>Press Run attempts. Each attempt appears here as it finishes.</p> : null}
          <div data-testid="attempts">
            {attemptsShown.map((a) => (
              <div key={a.attempt} className={`attempt ${finalAttempt === a.attempt ? "final" : ""}`} data-testid={`attempt-${a.attempt}`}>
                <span className="num">{a.attempt}</span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontWeight: 600 }}>{STATUS_NAME[a.status]}</strong>
                  <span className="muted">
                    {" "}
                    · {a.units} CU of {a.allowance ?? "?"} allowed · {a.ms} ms{priceWei ? ` · ${weiToHype(costWei(a.units), 18)} HYPE` : ""}
                  </span>
                  {finalAttempt === a.attempt ? <span className="badge good" style={{ marginLeft: 8 }}>final output</span> : null}
                  <pre>{a.error ?? JSON.stringify(a.value, null, 1)}</pre>
                  {a.log.length ? <pre style={{ opacity: 0.8 }}>{a.log.join("\n")}</pre> : null}
                  <p className="mono muted" style={{ fontSize: 11, margin: "6px 0 0", overflowWrap: "anywhere" }}>output hash {hashText(a.outputText)}</p>
                </div>
              </div>
            ))}
          </div>
          {runFresh ? (
            <p className="note" style={{ marginTop: 12 }} data-testid="run-summary">
              {runFresh.result.finalAttempt ? `Attempt ${runFresh.result.finalAttempt} produced the final output.` : "No attempt succeeded."} {runFresh.result.unitsUsed} CU in {runFresh.result.attempts.length} attempt{runFresh.result.attempts.length > 1 ? "s" : ""}; the failed ones are part of the total.
            </p>
          ) : run && !runFresh ? (
            <p className="note" style={{ marginTop: 12 }}>The form changed since this run. Run again before signing receipts.</p>
          ) : null}
          {runFresh && liveCheck ? (
            <div className="note" style={{ marginTop: 12 }} data-testid="live-check">
              <strong style={{ fontWeight: 600 }}>Live contract check, no wallet needed</strong>
              {liveCheck === "loading" ? (
                <p style={{ margin: "6px 0 0" }}>Asking {CONTRACT_NAME} on {CHAIN.name}…</p>
              ) : liveCheck === "failed" ? (
                <p style={{ margin: "6px 0 0" }}>The {CHAIN.name} RPC did not answer just now. Run again to retry the check.</p>
              ) : (
                <>
                  <p style={{ margin: "6px 0 0" }}>
                    {liveCheck.open.accepted
                      ? `${CONTRACT_NAME} answered checkOpen: it would accept these settings (budget, cap per attempt, attempts, price, deadline, script and input size)${liveCheck.open.runnerPending ? ". The runner is named when you connect a wallet or choose the hosted runner" : ""}.`
                      : `${CONTRACT_NAME} answered checkOpen: it would refuse these settings: ${liveCheck.open.refusals.join("; ")}.`}
                  </p>
                  <p style={{ margin: "6px 0 0" }}>
                    Tasks opened on the book so far: {liveCheck.tasks.toString()}. Read at block {liveCheck.block.toLocaleString("en-US")} from{" "}
                    <a className="link mono" href={explorerAddress(CONTRACTS.book)} target="_blank" rel="noreferrer">
                      {shortAddress(CONTRACTS.book)}
                    </a>
                    . This answer comes from the deployed contract; the run above happened in this browser and is not on chain until a task is opened and its receipts are recorded.
                  </p>
                </>
              )}
            </div>
          ) : null}
        </section>

        <section className="card" aria-labelledby="s4" style={{ order: 4 }}>
          <h2 id="s4" className="h3">Receipts and the record</h2>
          <p className="muted" style={{ fontSize: 13, margin: "6px 0 12px" }}>
            One EIP-712 receipt per attempt, signed by the task&apos;s runner, then one transaction records them all in {CONTRACT_NAME}.
          </p>
          {!task ? (
            <details data-testid="dry-receipt">
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Dry run: what attempt 1&apos;s receipt will say</summary>
              {runFresh?.result.attempts[0] ? (
                <pre className="codeblock" style={{ marginTop: 8 }}>
                  {JSON.stringify(
                    {
                      domain: { name: "RetriqReceiptBook", version: "1", chainId: CHAIN.id, verifyingContract: deployed ? CONTRACTS.book : "(not deployed yet)" },
                      message: {
                        taskId: "(assigned by the book when the task opens)",
                        attempt: 1,
                        scriptHash: runFresh.scriptHash,
                        inputHash: runFresh.inputHash,
                        computeUnits: runFresh.result.attempts[0].units,
                        cost: costWei(runFresh.result.attempts[0].units).toString(),
                        status: runFresh.result.attempts[0].status,
                        outputHash: hashText(runFresh.result.attempts[0].outputText),
                        durationMs: runFresh.result.attempts[0].ms,
                        runner: runnerAddress ?? "(the runner you choose)",
                      },
                    },
                    null,
                    1,
                  )}
                </pre>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>Run the script first.</p>
              )}
            </details>
          ) : (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {task.runner.toLowerCase() === (runner?.configured ? runner.address.toLowerCase() : "-") ? (
                <button type="button" className="btn dark sm" disabled={busy !== null} onClick={askHosted} data-testid="ask-hosted">
                  {busy === "hosted" ? "Runner is running…" : "Ask the hosted runner"}
                  <span className="ic">
                    <ArrowUpRight size={13} />
                  </span>
                </button>
              ) : (
                <button type="button" className="btn dark sm" disabled={busy !== null || !runFresh || !taskMatches} onClick={signWithWallet} data-testid="sign-wallet">
                  {busy === "sign" ? "Sign in wallet…" : runFresh ? `Sign ${runFresh.result.attempts.length} receipt${runFresh.result.attempts.length > 1 ? "s" : ""}` : "Run here first"}
                  <span className="ic">
                    <CheckIcon size={13} />
                  </span>
                </button>
              )}
            </div>
          )}
          {signed.length ? (
            <div style={{ marginTop: 12 }} data-testid="signed">
              {signed.map((s) => (
                <div key={s.receipt.attempt} className="attempt">
                  <span className="num">{s.receipt.attempt}</span>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontWeight: 600 }}>{STATUS_NAME[s.receipt.status]}</strong> <span className="muted">· {s.receipt.computeUnits} CU · cost {s.receipt.cost} wei</span>
                    <p className="mono muted" style={{ fontSize: 11, margin: "6px 0 0", overflowWrap: "anywhere" }}>digest {s.digest}</p>
                    <p className="mono muted" style={{ fontSize: 11, margin: "2px 0 0", overflowWrap: "anywhere" }}>signature {s.signature.slice(0, 42)}…</p>
                  </div>
                  <button type="button" className="chip" onClick={() => download(s)}>
                    Save
                  </button>
                </div>
              ))}
              {recordCheck ? <p className={`note ${recordCheck.length ? "bad" : "good"}`} style={{ marginTop: 8 }}>{recordCheck.length ? `checkReceipt on the live book would refuse the first receipt: ${recordCheck.join("; ")}.` : "checkReceipt on the live book: the first receipt is accepted."}</p> : null}
              {submitData ? (
                <details style={{ marginTop: 10 }}>
                  <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>Dry run: submitReceipts calldata ({((submitData.length - 2) / 2).toLocaleString("en-US")} bytes)</summary>
                  <pre className="codeblock" style={{ maxHeight: 140 }}>{submitData}</pre>
                </details>
              ) : null}
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn dark sm" disabled={busy !== null || !deployed || needWallet || !!recordCheck?.length} onClick={record} data-testid="record">
                  {busy === "record" ? "Confirm in wallet…" : `Record ${signed.length} receipt${signed.length > 1 ? "s" : ""}`}
                  <span className="ic">
                    <ArrowUpRight size={13} />
                  </span>
                </button>
              </div>
            </div>
          ) : null}
          {recordTx && task ? (
            <p className="note good" style={{ marginTop: 12 }} data-testid="recorded">
              Recorded in{" "}
              <a className="link" href={explorerTx(recordTx)} target="_blank" rel="noreferrer">
                this transaction
              </a>
              . <Link className="link" href={`/tasks/${task.id}`}>Open the task report</Link>
            </p>
          ) : null}
          {msg ? (
            <p className={`note ${msg.kind === "plain" ? "" : msg.kind}`} role="status" style={{ marginTop: 12 }} data-testid="run-msg">
              {msg.text}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
