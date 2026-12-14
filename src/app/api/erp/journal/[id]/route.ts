import { NextResponse } from "next/server";
import { getSessionStaff } from "@/lib/staff-auth";
import { deleteWorkLog, isMissingWorklogTable, WorklogError } from "@/lib/worklog-store";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin) return message("업무일지 화면에서 다시 시도해 주세요.", 403);
  const { id } = await context.params;
  try {
    await deleteWorkLog(staff, id);
  } catch (error) {
    if (error instanceof WorklogError) return message(error.message, error.status);
    if (isMissingWorklogTable(error)) return message("업무일지 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("삭제하지 못했습니다.", 500);
  }
  return NextResponse.json({ ok: true });
}
