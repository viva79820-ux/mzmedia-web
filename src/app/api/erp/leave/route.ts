import { NextResponse } from "next/server";
import { firstQuery } from "@/lib/approval";
import { isMissingApprovalTable, loadOwnLeave } from "@/lib/approval-store";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

export async function GET(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const year = firstQuery(new URL(request.url).searchParams.get("year") ?? undefined);
  try {
    const data = await loadOwnLeave(staff, year);
    return NextResponse.json({
      ok: true,
      staffId: staff.id,
      name: data.name,
      hireDate: data.hireDate,
      accrued: data.accrued,
      used: data.used,
      remaining: data.remaining,
      uses: data.uses,
      years: data.years,
      summary: data.summary,
    });
  } catch (error) {
    if (isMissingApprovalTable(error)) return message("결재 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("연차를 불러오지 못했습니다.", 500);
  }
}
