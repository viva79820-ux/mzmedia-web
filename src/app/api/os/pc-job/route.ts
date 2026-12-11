import { NextResponse } from "next/server";
import { latestPmJob } from "@/lib/office/pc-jobs";
import { getSessionStaff } from "@/lib/staff-auth";

export async function GET() {
  const staff = await getSessionStaff();
  if (!staff || staff.role !== "SUPER_ADMIN") return NextResponse.json({}, { status: staff ? 403 : 401 });
  return NextResponse.json({ job: await latestPmJob(staff.id) }, { headers: { "Cache-Control": "no-store" } });
}
