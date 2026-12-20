import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { JOBS, runJobs, type JobName } from "@/lib/jobs";

/**
 * Scheduled jobs endpoint. Call it every 15 minutes from any scheduler (system cron, Vercel Schedules,
 * GitHub Actions, Kubernetes CronJob) with:  Authorization: Bearer $CRON_SECRET
 * Optional ?jobs=documents,deadlines,tenders,savedSearches,cleanup to run a subset.
 */
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!got || !safeEqual(got, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const param = new URL(req.url).searchParams.get("jobs");
  const names = param ? (param.split(",").filter((n) => n in JOBS) as JobName[]) : undefined;
  const results = await runJobs(names);
  return NextResponse.json({ ok: true, ranAt: new Date().toISOString(), results });
}
export const GET = handle;
export const POST = handle;
