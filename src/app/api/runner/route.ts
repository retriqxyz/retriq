import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { runnerStatus } from "@/lib/server/runner";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/* GET /api/runner: whether this site runs a hosted runner, its address, lowest price and largest budget. Never the key. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "runner", 60, 1200))) return tooMany();
  return NextResponse.json(runnerStatus(), { headers: { "cache-control": "public, max-age=0, s-maxage=30" } });
}
