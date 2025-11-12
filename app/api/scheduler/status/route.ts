import { NextResponse } from "next/server";
import { ensureScheduler, getSchedulerStatus } from "@/lib/scheduler";

export const runtime = "nodejs";

export async function GET() {
  ensureScheduler();

  const status = getSchedulerStatus();
  return NextResponse.json(status);
}


