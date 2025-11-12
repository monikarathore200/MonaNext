import { NextResponse } from "next/server";
import { ensureScheduler, triggerSchedulerRun } from "@/lib/scheduler";

export const runtime = "nodejs";

export async function POST() {
  ensureScheduler();
  const result = await triggerSchedulerRun();

  return NextResponse.json(result, {
    status: result.triggered ? 200 : 409,
  });
}


