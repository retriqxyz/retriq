"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { AttemptResult, TaskResult } from "@/lib/run/meter.mjs";
import { EXAMPLES } from "@/lib/run/examples";
import { hashText } from "@/lib/run/receipt";
import { runInBrowser } from "@/lib/run/browser";

/*
 * The home page's numbers come from a real run: the first time the run section scrolls into view, the "Change of method"
 * example runs in a Web Worker in this browser with the metering rules, and every pane shows its actual attempts.
 * Nothing is pre-filled: until the run finishes the panes say so.
 */

export const HOME_EXAMPLE = EXAMPLES.find((e) => e.id === "method") ?? EXAMPLES[0];

type State = { status: "idle" | "running" | "done" | "error"; attempts: AttemptResult[]; result: TaskResult | null; error: string | null; scriptHash: string; inputHash: string; start: () => void };

const Ctx = createContext<State | null>(null);

export function LiveRunProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<State["status"]>("idle");
  const [attempts, setAttempts] = useState<AttemptResult[]>([]);
  const [result, setResult] = useState<TaskResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const scriptHash = hashText(HOME_EXAMPLE.script);
  const inputHash = hashText(HOME_EXAMPLE.input);
  const start = () => {
    if (started.current) return;
    started.current = true;
    setStatus("running");
    runInBrowser(
      { script: HOME_EXAMPLE.script, input: HOME_EXAMPLE.input, scriptHash, inputHash, budgetUnits: HOME_EXAMPLE.budget, maxUnitsPerAttempt: HOME_EXAMPLE.perAttempt, maxAttempts: HOME_EXAMPLE.attempts },
      (a) => setAttempts((xs) => [...xs, a]),
    )
      .then((r) => {
        setResult(r);
        setAttempts(r.attempts);
        setStatus("done");
      })
      .catch((e: Error) => {
        setError(e.message);
        setStatus("error");
      });
  };
  return <Ctx.Provider value={{ status, attempts, result, error, scriptHash, inputHash, start }}>{children}</Ctx.Provider>;
}

export function useLiveRun() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useLiveRun outside LiveRunProvider");
  return c;
}

/** Starts the shared run when this element comes into view. */
export function StartWhenSeen({ children, className }: { children: React.ReactNode; className?: string }) {
  const { start } = useLiveRun();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting) {
        start();
        io.disconnect();
      }
    }, { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [start]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
