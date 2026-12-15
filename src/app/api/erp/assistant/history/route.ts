import { NextResponse } from "next/server";
import { isMissingHistoryTable, listOwnHistory } from "@/lib/assistant-history";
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

export async function GET(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (!(await pageAllowed(staff.role, "/erp/assistant"))) return message("이 화면을 열 수 없습니다.", 403);
  if (!sameOrigin(request)) return message("검색 도우미 화면에서 다시 열어 주세요.", 403);
  try {
    const items = await listOwnHistory(staff.id);
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    if (isMissingHistoryTable(error)) return message("검색 이력 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("검색 이력을 불러오지 못했습니다.", 500);
  }
}
