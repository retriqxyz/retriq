/// <reference lib="webworker" />
/*
 * Runs tasks off the main thread in the visitor's browser: QuickJS (WebAssembly, the release-sync build of
 * quickjs-emscripten 0.32.0, the same .wasm the server uses, served from /sandbox/) with the metering rules in meter.mjs. The page can terminate this worker at any time; the
 * meter itself stops each attempt at its allowance.
 */
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import base from "@jitl/quickjs-wasmfile-release-sync";
import { runTask, runAttempt } from "./meter.mjs";

let mod: unknown = null;
const variant = newVariant(base, { wasmLocation: "/sandbox/quickjs-0.32.0.wasm" });

self.onmessage = async (e: MessageEvent) => {
  const { id, kind, params } = e.data as { id: number; kind: "task" | "calibrate"; params: Record<string, unknown> };
  try {
    mod ??= await newQuickJSWASMModuleFromVariant(variant);
    if (kind === "calibrate") {
      const allowance = Number(params.allowance) || 2000;
      const t0 = performance.now();
      const a = runAttempt(mod, { script: "function main(){ let x = 0; for(;;) x = (x * 31 + 7) % 1000003; }", input: "", attempt: 1, maxAttempts: 1, allowance, lastError: null, scriptHash: "0x0", inputHash: "0x0" });
      (self as unknown as Worker).postMessage({ id, type: "done", result: { units: a.units, ms: performance.now() - t0 } });
      return;
    }
    const result = runTask(mod, {
      ...(params as unknown as Parameters<typeof runTask>[1]),
      onAttempt: (a: unknown) => (self as unknown as Worker).postMessage({ id, type: "attempt", attempt: a }),
    });
    (self as unknown as Worker).postMessage({ id, type: "done", result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
