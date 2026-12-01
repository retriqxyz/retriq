import { NextResponse } from "next/server";
import { badBody, clientIp, readBody, tooLarge } from "@/lib/guard";
import { RunnerRefusal, runHosted, runnerConfig } from "@/lib/server/runner";
import { admitRun } from "@/lib/server/runGate";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * POST /api/run {"taskId": n}: the hosted runner runs task n's published script and answers with one signed receipt per
 * attempt not yet recorded. It sends no transaction. Admission (src/lib/server/runGate.ts): per network, per /24 or /48,
 * a site-wide ceiling for all callers, and at most 2 runs at once per instance. It only executes a task that exists on
 * chain, is open, names this runner and fits its budget cap; each run has hard CU, wall-clock, memory and stack caps.
 */
export async function POST(request: Request) {
  const c = runnerConfig();
  if (!c.configured) return NextResponse.json({ error: c.reason }, { status: 503 });
  const body = await readBody<{ taskId?: unknown }>(request, 256);
  if (!body.ok) return body.tooLarge ? tooLarge() : badBody();
  const id = body.value?.taskId;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: "taskId must be a positive whole number." }, { status: 400 });
  const gate = await admitRun(getStore(), clientIp(request));
  if (!gate.ok) return NextResponse.json({ error: gate.reason }, { status: gate.status, headers: { "retry-after": "30" } });
  try {
    const out = await runHosted(id);
    return NextResponse.json({ runner: c.address, ...out }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof RunnerRefusal) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "The runner could not read the chain right now." }, { status: 503 });
  } finally {
    gate.release();
  }
}
