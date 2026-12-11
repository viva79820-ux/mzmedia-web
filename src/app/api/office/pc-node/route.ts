import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { claimPmJob, pmNode, returnPmJob } from "@/lib/office/pc-jobs";

export const runtime = "nodejs";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const token = process.env.PM_BETA_NODE_TOKEN;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (token ?? ""));
  if (!token || token.length < 32 || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return json({ error: "Unauthorized" }, 401);
  }
  const body = await request.json().catch(() => null);
  if (!body || body.node !== pmNode) return json({ error: "Invalid node" }, 400);
  if (body.action === "claim") return json({ job: await claimPmJob() });
  if (body.action === "return" && [body.id, body.lease].every(value => typeof value === "string" && /^[a-f0-9-]{36}$/.test(value)) &&
      typeof body.fileId === "string" && /^[A-Za-z0-9_-]{15,100}$/.test(body.fileId)) {
    return await returnPmJob(body.id, body.lease, body.fileId) ? json({ status: "review" }) : json({ error: "Invalid claim" }, 409);
  }
  return json({ error: "Invalid action" }, 400);
}
