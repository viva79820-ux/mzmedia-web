import { NextResponse } from "next/server";
import { ApprovalError, decideApproval, decisionFrom, isMissingApprovalTable, loadDetail } from "@/lib/approval-store";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const { id } = await context.params;
  try {
    const doc = await loadDetail(staff, id);
    if (!doc) return message("문서를 찾을 수 없습니다.", 404);
    return NextResponse.json({ ok: true, document: doc });
  } catch (error) {
    if (isMissingApprovalTable(error)) return message("결재 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("문서를 불러오지 못했습니다.", 500);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return message("결재 문서에서 다시 처리해 주세요.", 403);
  }
  const body = (await request.json().catch(() => null)) as { action?: unknown; comment?: unknown } | null;
  const action = decisionFrom(body?.action);
  if (!action) return message("승인, 반려, 회수 중 하나를 선택해 주세요.", 400);
  const { id } = await context.params;
  try {
    const saved = await decideApproval(staff, id, action, typeof body?.comment === "string" ? body.comment : "");
    return NextResponse.json({ ok: true, ...saved });
  } catch (error) {
    if (error instanceof ApprovalError) return message(error.message, error.status);
    if (isMissingApprovalTable(error)) return message("결재 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("처리하지 못했습니다.", 500);
  }
}
