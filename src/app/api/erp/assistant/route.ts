import { NextResponse } from "next/server";
import { answerAssistant } from "@/lib/assistant-answer";
import { isMissingHistoryTable, saveAssistantHistory } from "@/lib/assistant-history";
import { pageAllowed } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";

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
  if (!(await pageAllowed(staff.role, "/erp/assistant"))) return message("이 화면을 열 수 없습니다.", 403);
  if (!sameOrigin(request)) return message("검색 도우미 화면에서 다시 질문해 주세요.", 403);
  const body = (await request.json().catch(() => null)) as { question?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question : "";
  if (!question.trim()) return message("질문을 입력해 주세요.", 400);
  try {
    const { reply, record } = await answerAssistant(staff, question);
    let history = null;
    if (record) {
      try {
        history = await saveAssistantHistory(staff.id, record.kind);
      } catch (error) {
        if (!isMissingHistoryTable(error)) throw error;
      }
    }
    return NextResponse.json({ ok: true, ...reply, history });
  } catch (error) {
    console.error(error);
    return message("질문을 처리하지 못했습니다.", 500);
  }
}
