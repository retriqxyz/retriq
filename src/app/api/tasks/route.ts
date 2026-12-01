import { NextResponse } from "next/server";
import { bookLive } from "@/config/contracts";
import { allowPublic, tooMany } from "@/lib/guard";
import { listTasks } from "@/lib/server/book";
import { getStore } from "@/lib/server/store";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/* GET /api/tasks: the newest 40 tasks of RetriqReceiptBook, read from Elysium. Single flight + 8 s memo. */

let memo: { at: number; value: unknown } | null = null;
let inflight: Promise<unknown> | null = null;

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "tasks", 30, 600))) return tooMany();
  if (!bookLive()) return NextResponse.json({ deployed: false, count: 0, tasks: [] }, { headers: { "cache-control": "public, max-age=0, s-maxage=30" } });
  if (memo && Date.now() - memo.at < 8_000) return ok(memo.value);
  try {
    inflight ??= listTasks(40)
      .then((v) => {
        const value = { deployed: true, ...v, readAt: Date.now() };
        memo = { at: Date.now(), value };
        return value;
      })
      .finally(() => {
        inflight = null;
      });
    return ok(await inflight);
  } catch (e) {
    return fail(e);
  }
}
