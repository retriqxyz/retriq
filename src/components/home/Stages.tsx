"use client";

import { useEffect, useRef, useState } from "react";
import { CHAIN } from "@/config/brand";
import { CONTRACT_NAME, bookLive } from "@/config/contracts";
import { StippleField } from "@/components/site/StippleField";
import { HOME_EXAMPLE, StartWhenSeen, useLiveRun } from "@/components/home/LiveRun";
import { hashText } from "@/lib/run/receipt";
import { STATUS_NAME } from "@/lib/run/meter.mjs";

/*
 * Sticky stage list + window mock (reference "stages" pattern). Scrolling through the track moves the active stage; every
 * pane shows the real run of the home example (LiveRun), or says that it is still running.
 */

const STAGES = [
  { t: "Budget", d: "One compute budget for the whole task, a cap per attempt and a number of tries. The run stops the moment the budget is spent." },
  { t: "Sandbox", d: "Every attempt is a fresh QuickJS sandbox with no network. It gets the previous attempt's error, so the script can change approach." },
  { t: "Receipt", d: "The runner signs one EIP-712 receipt per attempt: compute units, cost, status, and hashes of the script, input and output." },
  { t: "Book", d: `${CONTRACT_NAME} on ${CHAIN.name} checks each receipt, keeps failed attempts and their cost, and marks the attempt that produced the output.` },
];

export function Stages() {
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const steps = track.current?.querySelectorAll<HTMLElement>(".stage-steps > div");
    if (!steps?.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    steps.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  return (
    <div className="stages" ref={track}>
      <div className="stages-track">
        <div className="stages-pin">
          <ul className="stage-list" aria-label="How a task runs">
            {STAGES.map((s, i) => (
              <li key={s.t}>
                <button type="button" className={i === active ? "on" : ""} onClick={() => setActive(i)} aria-pressed={i === active}>
                  <span className="t">{s.t}</span>
                  <span className="d">{s.d}</span>
                </button>
              </li>
            ))}
          </ul>
          <StartWhenSeen>
            <div className="window">
              <StippleField variant="window" className="" />
              <div className="win">
                <div className="win-bar">
                  <i />
                  <i />
                  <i />
                  <span>Retriq: {STAGES[active].t}</span>
                </div>
                <div className="win-body">
                  <div className="pane" key={active}>
                    {active === 0 ? <BudgetPane /> : active === 1 ? <SandboxPane /> : active === 2 ? <ReceiptPane /> : <BookPane />}
                  </div>
                </div>
              </div>
            </div>
          </StartWhenSeen>
        </div>
        <div className="stage-steps" aria-hidden="true">
          {STAGES.map((s, i) => (
            <div key={s.t} data-i={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Pending() {
  const { status, error } = useLiveRun();
  return <span className="muted" style={{ fontSize: 13, display: "block" }}>{status === "error" ? `The sandbox could not start here: ${error}` : "Running the example in this browser…"}</span>;
}

function BudgetPane() {
  const { result } = useLiveRun();
  const used = result?.unitsUsed ?? 0;
  return (
    <div>
      <p className="kicker muted" style={{ margin: 0 }}>Task budget · {HOME_EXAMPLE.title}</p>
      <p style={{ fontSize: 40, letterSpacing: "-0.04em", margin: "10px 0 4px" }} className="mono">
        {HOME_EXAMPLE.budget.toLocaleString("en-US")} CU
      </p>
      <p className="muted" style={{ margin: "0 0 16px", fontSize: 13 }}>
        up to {HOME_EXAMPLE.perAttempt} CU per attempt · {HOME_EXAMPLE.attempts} attempts at most
      </p>
      <div className="budget-line" aria-label="Budget used">
        <span style={{ width: `${Math.min(100, (used / HOME_EXAMPLE.budget) * 100)}%` }} />
      </div>
      <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>
        {result ? `${used.toLocaleString("en-US")} CU used by ${result.attempts.length} attempts in this browser just now; ${(HOME_EXAMPLE.budget - used).toLocaleString("en-US")} CU left.` : <Pending />}
      </p>
    </div>
  );
}

function SandboxPane() {
  const { attempts } = useLiveRun();
  if (!attempts.length) return <Pending />;
  const max = Math.max(...attempts.map((a) => a.units), 1);
  return (
    <div className="bars">
      <p className="kicker muted" style={{ margin: 0 }}>Attempts, measured in this browser</p>
      {attempts.map((a, i) => (
        <div className="bar-row" key={a.attempt}>
          <span className="mono">#{a.attempt} {STATUS_NAME[a.status]}</span>
          <span className="bar-track">
            <span className={`bar-fill ${a.status === 2 ? "failed" : a.status === 3 ? "halted" : ""}`} style={{ "--w": `${Math.max(6, (a.units / max) * 100)}%`, "--i": i } as React.CSSProperties} />
          </span>
          <span className="mono" style={{ textAlign: "right" }}>{a.units} CU</span>
        </div>
      ))}
      {attempts
        .filter((a) => a.error)
        .slice(0, 2)
        .map((a) => (
          <p key={a.attempt} className="mono muted" style={{ fontSize: 11.5, margin: 0 }}>
            #{a.attempt}: {a.error}
          </p>
        ))}
    </div>
  );
}

function ReceiptPane() {
  const { attempts, scriptHash, inputHash } = useLiveRun();
  const a = attempts[attempts.length - 1];
  if (!a) return <Pending />;
  return (
    <div>
      <p className="kicker muted" style={{ margin: "0 0 12px" }}>EIP-712 Receipt, attempt {a.attempt} (unsigned here)</p>
      <dl className="kv">
        <dt>taskId</dt>
        <dd>assigned when the task opens</dd>
        <dt>attempt</dt>
        <dd>{a.attempt}</dd>
        <dt>scriptHash</dt>
        <dd>{scriptHash.slice(0, 22)}…</dd>
        <dt>inputHash</dt>
        <dd>{inputHash.slice(0, 22)}…</dd>
        <dt>computeUnits</dt>
        <dd>{a.units}</dd>
        <dt>status</dt>
        <dd>
          {a.status} ({STATUS_NAME[a.status]})
        </dd>
        <dt>outputHash</dt>
        <dd className="typing">{hashText(a.outputText).slice(0, 22)}…</dd>
        <dt>durationMs</dt>
        <dd>{a.ms}</dd>
      </dl>
    </div>
  );
}

function BookPane() {
  const { result } = useLiveRun();
  return (
    <div>
      <p className="kicker muted" style={{ margin: "0 0 12px" }}>What {CONTRACT_NAME} keeps</p>
      <dl className="kv">
        <dt>attempts</dt>
        <dd>{result ? `${result.attempts.length}, each with its own cost` : "…"}</dd>
        <dt>finalAttempt</dt>
        <dd>{result ? (result.finalAttempt ? `#${result.finalAttempt}` : "none (exhausted)") : "…"}</dd>
        <dt>unitsUsed</dt>
        <dd>{result ? `${result.unitsUsed} of ${HOME_EXAMPLE.budget}` : "…"}</dd>
        <dt>refused</dt>
        <dd>wrong signer, wrong order, replays, over budget</dd>
        <dt>contract</dt>
        <dd>{bookLive() ? "live on Elysium" : "not deployed yet: dry runs only"}</dd>
      </dl>
    </div>
  );
}
