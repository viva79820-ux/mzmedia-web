import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { accessGroup, accessWriteError, isMissingAccessTable, knownAccessWrite } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status: number) {
  return NextResponse.json({ ok: false, message: text }, { status });
}

export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (accessGroup(staff.role) !== "OWNER") return message("대표만 바꿀 수 있습니다.", 403);

  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return message("설정 화면에서 다시 저장해 주세요.", 403);
  }

  const body = (await request.json().catch(() => null)) as { rows?: unknown } | null;
  if (!body || !Array.isArray(body.rows)) return message("저장 내용을 확인해 주세요.", 400);
  const rows = body.rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { key?: unknown; group?: unknown; visible?: unknown };
    if (typeof item.key !== "string" || typeof item.group !== "string" || typeof item.visible !== "boolean") return [];
    return [{ key: item.key, group: item.group, visible: item.visible }];
  });
  const problem = accessWriteError(rows);
  if (problem) return message(problem, 400);
  const writes = knownAccessWrite(rows);

  try {
    await prisma.$transaction(
      writes.map((row) =>
        prisma.erpPageAccess.upsert({
          where: { pageKey_group: { pageKey: row.key, group: row.group } },
          create: { pageKey: row.key, group: row.group, visible: row.visible },
          update: { visible: row.visible },
        }),
      ),
    );
  } catch (error) {
    if (isMissingAccessTable(error)) return message("페이지 권한 저장소를 아직 적용하지 않았습니다.", 503);
    console.error(error);
    return message("저장하지 못했습니다.", 500);
  }

  return NextResponse.json({ ok: true });
}
