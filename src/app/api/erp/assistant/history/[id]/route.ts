import { NextResponse } from "next/server";
import { replayAssistant } from "@/lib/assistant-answer";
import { deleteOwnHistory, isMissingHistoryTable, loadOwnHistory } from "@/lib/assistant-history";
import { pageAllowed } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

function sameOrigin(request: Request) {
  const url = new URL(request.url);
  const expected = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  const origin = request.headers.get("origin");
  if (origin) return origin === expected;
  if (request.headers.get("sec-fetch-site") === "same-origin") return true;
  return (request.headers.get("referer") ?? "").startsWith(`${expected}/`);
}

function writeSameOrigin(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return request.headers.get("origin") === origin && /^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "");
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (!(await pageAllowed(staff.role, "/erp/assistant"))) return message("이 화면을 열 수 없습니다.", 403);
  if (!sameOrigin(request)) return message("검색 도우미 화면에서 다시 열어 주세요.", 403);
  const { id } = await context.params;
  try {
    const item = await loadOwnHistory(staff.id, id);
    if (!item) return message("검색 이력을 찾을 수 없습니다.", 404);
    const reply = await replayAssistant(staff, item.kind, item.askedOn);
    const replayed = !reply.withheld;
    return NextResponse.json({
      ok: true,
      item,
      answer: reply.answer,
      href: replayed ? reply.href : undefined,
      linkLabel: replayed ? reply.linkLabel : undefined,
      links: replayed ? reply.links : undefined,
      withheld: reply.withheld === true,
      replayed,
    });
  } catch (error) {
    if (isMissingHistoryTable(error)) return message("검색 이력 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("검색 이력을 불러오지 못했습니다.", 500);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (!(await pageAllowed(staff.role, "/erp/assistant"))) return message("이 화면을 열 수 없습니다.", 403);
  if (!writeSameOrigin(request)) return message("검색 도우미 화면에서 다시 시도해 주세요.", 403);
  const { id } = await context.params;
  try {
    const removed = await deleteOwnHistory(staff.id, id);
    if (!removed) return message("검색 이력을 찾을 수 없습니다.", 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isMissingHistoryTable(error)) return message("검색 이력 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("검색 이력을 지우지 못했습니다.", 500);
  }
}
