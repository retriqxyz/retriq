"use client";

import type { AttemptResult, TaskResult } from "./meter.mjs";

/*
 * Browser side of a run: one Web Worker per run (terminated afterwards, or after HARD_STOP_MS whatever happens), so a
 * runaway script can never freeze the page. The meter stops every attempt at its allowance; the hard stop is only a
 * safety net, and a run stopped by it is reported as stopped, never as a result.
 */

const HARD_STOP_MS = 120_000;
let seq = 0;

function spawn() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

export function runInBrowser(
  params: { script: string; input: string; scriptHash: string; inputHash: string; budgetUnits: number; maxUnitsPerAttempt: number; maxAttempts: number },
  onAttempt?: (a: AttemptResult) => void,
): Promise<TaskResult> {
  return new Promise((resolve, reject) => {
    const w = spawn();
    const id = ++seq;
    const timer = window.setTimeout(() => {
      w.terminate();
      reject(new Error("The browser stopped this run after two minutes; nothing from it was kept."));
    }, HARD_STOP_MS);
    w.onmessage = (e: MessageEvent) => {
      const m = e.data as { id: number; type: string; attempt?: AttemptResult; result?: TaskResult; message?: string };
      if (m.id !== id) return;
      if (m.type === "attempt" && m.attempt) onAttempt?.(m.attempt);
      if (m.type === "done") {
        window.clearTimeout(timer);
        w.terminate();
        resolve(m.result as TaskResult);
      }
      if (m.type === "error") {
        window.clearTimeout(timer);
        w.terminate();
        reject(new Error(m.message ?? "The sandbox failed to start."));
      }
    };
    w.onerror = (e) => {
      window.clearTimeout(timer);
      w.terminate();
      reject(new Error(e.message || "The sandbox failed to start in this browser."));
    };
    w.postMessage({ id, kind: "task", params });
  });
}

/** Measures how long compute units take on this device: runs a busy loop for `allowance` CU. */
export function calibrate(allowance = 2000): Promise<{ units: number; ms: number }> {
  return new Promise((resolve, reject) => {
    const w = spawn();
    const id = ++seq;
    w.onmessage = (e: MessageEvent) => {
      const m = e.data as { id: number; type: string; result?: { units: number; ms: number }; message?: string };
      if (m.id !== id) return;
      w.terminate();
      if (m.type === "done" && m.result) resolve(m.result);
      else reject(new Error(m.message ?? "Calibration failed."));
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message || "Calibration failed."));
    };
    w.postMessage({ id, kind: "calibrate", params: { allowance } });
  });
}
