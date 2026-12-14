import { NextResponse } from "next/server";
import { getSessionStaff } from "@/lib/staff-auth";
import { createWorkLog, isMissingWorklogTable, WorklogError } from "@/lib/worklog-store";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

function sameOrigin(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return request.headers.get("origin") === origin && /^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "");
}

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (!sameOrigin(request)) return message("업무일지 화면에서 다시 저장해 주세요.", 403);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return message("저장 내용을 확인해 주세요.", 400);
  try {
    await createWorkLog(staff, body);
  } catch (error) {
    if (error instanceof WorklogError) return message(error.message, error.status);
    if (isMissingWorklogTable(error)) return message("업무일지 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("저장하지 못했습니다.", 500);
  }
  return NextResponse.json({ ok: true });
}
