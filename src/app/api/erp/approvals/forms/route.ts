import { NextResponse } from "next/server";
import { ApprovalError, isMissingApprovalTable, saveForm } from "@/lib/approval-store";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return message("양식 관리 화면에서 다시 저장해 주세요.", 403);
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return message("양식 내용을 확인해 주세요.", 400);
  try {
    const saved = await saveForm(staff, body);
    return NextResponse.json({ ok: true, id: saved.id });
  } catch (error) {
    if (error instanceof ApprovalError) return message(error.message, error.status);
    if (isMissingApprovalTable(error)) return message("결재 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("저장하지 못했습니다.", 500);
  }
}
