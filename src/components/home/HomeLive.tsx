"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, bookLive } from "@/config/contracts";
import { gwei, useChain } from "@/components/site/useChain";
import { ArrowUpRight } from "@/components/site/Icons";
import { HOME_EXAMPLE, StartWhenSeen, useLiveRun } from "@/components/home/LiveRun";
import { STATUS_NAME, METER_VERSION } from "@/lib/run/meter.mjs";
import { hashText } from "@/lib/run/receipt";

/** Bottom strip of the hero: live Elysium facts (in place of the reference's client logos). */
export function HeroFacts() {
  const { snap, error } = useChain();
  return (
    <div className="facts-row" data-testid="hero-facts">
      <span>
        <i className={`live-dot ${error ? "bad" : snap ? "" : "off"}`} /> {CHAIN.name} block <b data-testid="hero-block">{snap?.block?.toLocaleString("en-US") ?? "…"}</b>
      </span>
      <span>
        gas <b>{snap ? gwei(snap.gasPriceWei) : "…"}</b> gwei
      </span>
      <span>
        {CONTRACT_NAME} <b>{bookLive() ? (snap?.book ? `${snap.book.tasks ?? "?"} tasks` : "…") : "not deployed yet"}</b>
      </span>
      <span>
        meter <b>v{METER_VERSION}</b>
      </span>
    </div>
  );
}

const FIELDS = [
  { k: "Task", d: "The task id in the book. One task = one script, one input, one budget, one runner." },
  { k: "Attempt", d: "1, 2, 3… The book only accepts the next number, so an attempt can neither be skipped nor recorded twice." },
  { k: "Compute units", d: "What the attempt used, counted by the meter. Never more than its allowance; a halted attempt is charged exactly the allowance." },
  { k: "Cost", d: "Compute units times the task's price per unit, in wei of HYPE. Zero when the task is free." },
  { k: "Status", d: "Succeeded, Failed (the script threw) or Halted (it reached its allowance). Failed attempts stay on the bill." },
  { k: "Output hash", d: "keccak256 of the attempt's output document: the return value or the error, plus its log lines." },
  { k: "Script hash", d: "keccak256 of the exact script. The script itself is published with the task, so anyone can run it again." },
  { k: "Runner", d: "The address that ran the attempt and signed the receipt. The book refuses any other signer." },
];

/** "A receipt records" slash list, cycling (reference: industries list). */
export function SlashFields() {
  const [i, setI] = useState(0);
  const paused = useRef(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => {
      if (!paused.current && document.visibilityState === "visible") setI((v) => (v + 1) % FIELDS.length);
    }, 2200);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="slash" onMouseEnter={() => (paused.current = true)} onMouseLeave={() => (paused.current = false)}>
      <div>
        <p className="muted" style={{ margin: 0, fontSize: 15 }}>Every receipt records the same eight fields.</p>
        <p className="slash-words">
          {FIELDS.map((f, n) => (
            <span key={f.k}>
              <span className={n === i ? "on" : ""} onClick={() => setI(n)} style={{ cursor: "pointer" }}>
                {f.k}
              </span>
              {n < FIELDS.length - 1 ? <i>/</i> : null}
            </span>
          ))}
        </p>
      </div>
      <div className="panel-dark" aria-live="polite">
        <p className="kicker" style={{ margin: 0, color: "var(--mint)" }}>
          Field {i + 1} of {FIELDS.length}
        </p>
        <p className="pane" key={i} style={{ fontSize: "clamp(1.5rem, 2.2vw, 2.1rem)", lineHeight: 1.12, letterSpacing: "-0.03em", margin: "18px 0 0" }}>
          {FIELDS[i].k}
        </p>
        <p className="pane" key={`d${i}`} style={{ color: "var(--cloud-dim)", maxWidth: 440, marginTop: 12 }}>
          {FIELDS[i].d}
        </p>
        <p className="mono" style={{ position: "absolute", left: 26, bottom: 22, margin: 0, fontSize: 11.5, color: "var(--cloud-faint)" }}>
          Receipt(uint256 taskId, uint32 attempt, bytes32 scriptHash, bytes32 inputHash, uint64 computeUnits, uint128 cost, uint8 status, bytes32 outputHash, uint32 durationMs, address runner)
        </p>
      </div>
    </div>
  );
}

/** The "case study" slot: the real run of the home example, attempt by attempt. */
export function CaseRun() {
  const { attempts, result, status, error } = useLiveRun();
  return (
    <StartWhenSeen className="case">
      <div className="txt">
        <h3 className="h3" style={{ fontWeight: 600 }}>
          {HOME_EXAMPLE.title}: {result ? (result.finalAttempt ? `attempt ${result.finalAttempt} produced the output, ${result.unitsUsed} CU in total.` : `no attempt succeeded, ${result.unitsUsed} CU spent.`) : "running in this browser."}
        </h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          {HOME_EXAMPLE.summary} This ran in your browser a moment ago, in the same sandbox and meter the runner uses. The earlier attempts&apos; cost is part of the total.
        </p>
        <div>
          <Link href={`/run?example=${HOME_EXAMPLE.id}`} className="btn sm outline">
            Open it in the run console
            <span className="ic">
              <ArrowUpRight size={13} />
            </span>
          </Link>
        </div>
      </div>
      <div className="box" data-testid="home-run">
        {status === "error" ? <p className="note bad">The sandbox could not start in this browser: {error}</p> : null}
        {!attempts.length && status !== "error" ? <p className="muted">Waiting for the first attempt…</p> : null}
        {attempts.map((a) => (
          <div key={a.attempt} className={`attempt ${result?.finalAttempt === a.attempt ? "final" : ""}`}>
            <span className="num">{a.attempt}</span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontWeight: 600 }}>{STATUS_NAME[a.status]}</strong> <span className="muted">· {a.units} CU · {a.ms} ms here</span>
              <pre>{a.error ?? JSON.stringify(a.value)}</pre>
            </div>
            <span className="mono muted" style={{ fontSize: 11 }} title="keccak256 of the output document">
              {hashText(a.outputText).slice(0, 10)}…
            </span>
          </div>
        ))}
      </div>
    </StartWhenSeen>
  );
}

/** Digit roll of the live block number (reference: the rolling funding figure). */
export function BlockRoll() {
  const { snap } = useChain();
  const [shown, setShown] = useState<string | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting) seen.current = true;
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (snap?.block) {
      const t = window.setTimeout(() => setShown(snap.block!.toLocaleString("en-US")), seen.current ? 0 : 300);
      return () => window.clearTimeout(t);
    }
  }, [snap?.block]);
  const text = shown ?? "0,000,000";
  return (
    <span ref={ref} aria-label={shown ? `block ${shown}` : "reading the block number"} style={{ whiteSpace: "nowrap" }}>
      {text.split("").map((ch, i) =>
        /\d/.test(ch) ? (
          <span className="roll" key={i} aria-hidden="true">
            <span className="col" style={{ transform: `translateY(-${Number(ch) * 10}%)`, "--i": i } as React.CSSProperties}>
              {Array.from({ length: 10 }, (_, d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

export function TrustFacts() {
  const { snap } = useChain();
  const [runner, setRunner] = useState<{ configured: boolean; address?: string; reason?: string } | null>(null);
  useEffect(() => {
    fetch("/api/runner")
      .then((r) => r.json())
      .then(setRunner)
      .catch(() => setRunner(null));
  }, []);
  return (
    <div className="facts">
      <div className="fact">
        <h4>{CONTRACT_NAME}</h4>
        <p>
          {bookLive() ? (
            <>
              <a className="link" href={`${CHAIN.explorer}/address/${CONTRACTS.book}?tab=logs`} target="_blank" rel="noreferrer">
                {CONTRACTS.book.slice(0, 10)}…
              </a>{" "}
              · {snap?.book?.tasks ?? "…"} tasks · code {snap?.book ? (snap.book.hasCode ? "present" : "missing") : "…"}
            </>
          ) : (
            "Not deployed yet. Every write on this site shows its exact calldata as a dry run until it is."
          )}
        </p>
      </div>
      <div className="fact">
        <h4>Hosted runner</h4>
        <p>{runner === null ? "Reading /api/runner…" : runner.configured ? `Signs as ${runner.address?.slice(0, 10)}…; serves tasks that name it.` : "Runner not configured on this site yet. You can be your own runner: your wallet signs the receipts."}</p>
      </div>
      <div className="fact">
        <h4>Same meter everywhere</h4>
        <p>Browser, hosted runner and the Node runner share one file of metering rules (v{METER_VERSION}), so a receipt can be checked by running the script again.</p>
      </div>
      <div className="fact">
        <h4>What we do not claim</h4>
        <p>Compute units are not seconds. A self-signed receipt proves who signed it, not that the signer is honest; the re-run is what checks it.</p>
      </div>
    </div>
  );
}
