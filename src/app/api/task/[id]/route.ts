import { NextResponse } from "next/server";
import { bookLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { readTaskView } from "@/lib/server/book";
import { getStore } from "@/lib/server/store";
import { bad, fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/* GET /api/task/<id>: one task with every recorded attempt, the published script and input, and its event history. */

const memo = new Map<number, { at: number; value: unknown }>();
const inflight = new Map<number, Promise<unknown>>();

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await allowPublic(getStore(), request, "task", 60, 1200))) return tooMany();
  const { id: raw } = await params;
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) return bad("Task id must be a positive whole number.");
  if (!bookLive()) return NextResponse.json({ error: "RetriqReceiptBook is not deployed yet." }, { status: 404 });
  const id = Number(raw);
  const m = memo.get(id);
  if (m && Date.now() - m.at < 5_000) return ok(m.value, 5);
  try {
    let p = inflight.get(id);
    if (!p) {
      p = readTaskView(id).finally(() => inflight.delete(id));
      inflight.set(id, p);
    }
    const v = await p;
    if (!v) return NextResponse.json({ error: `Task ${id} does not exist.` }, { status: 404 });
    if (memo.size > 500) memo.clear();
    memo.set(id, { at: Date.now(), value: v });
    return ok(v, 5);
  } catch (e) {
    return fail(e);
  }
}
