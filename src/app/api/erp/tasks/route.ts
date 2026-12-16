import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { pageAllowed } from "@/lib/erp-access";
import { parseErpDay } from "@/lib/erp-schedule";
import { isManagerPlus } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

const TITLE_MAX = 100;

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

function sameOriginJson(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return request.headers.get("origin") === origin
    && /^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "");
}

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value) && !/\s/.test(value);
}

// Routine work only. Estimate links, reviewers, and status stay on their own writes.
export async function POST(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return fail("직원 로그인이 필요합니다.", 401);
  // 업무일정표는 회계를 화면에서 돌려보낸다. pageAllowed만으로는 그 제한이 빠진다.
  if (staff.role === "ACCOUNTING" || !(await pageAllowed(staff.role, "/erp/work"))) {
    return fail("이 화면을 열 수 없습니다.", 403);
  }
  if (!sameOriginJson(request)) return fail("ERP 화면에서 다시 제출해 주세요.", 403);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("요청을 확인해 주세요.", 400);
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > TITLE_MAX) return fail("업무명을 1~100자로 입력해 주세요.", 400);
  if (typeof body.dueDate !== "string" || (body.dueDate !== "" && !parseErpDay(body.dueDate))) {
    return fail("마감일은 비우거나 YYYY-MM-DD로 입력해 주세요.", 400);
  }

  let assigneeId = staff.id;
  if (body.assigneeId !== undefined) {
    if (!isId(body.assigneeId)) return fail("활성 직원을 선택해 주세요.", 400);
    if (body.assigneeId !== staff.id && !isManagerPlus(staff.role)) {
      return fail("다른 직원에게는 대표 또는 PM만 배정할 수 있습니다.", 403);
    }
    assigneeId = body.assigneeId;
  }

  try {
    if (assigneeId !== staff.id) {
      const assignee = await prisma.staff.findFirst({
        where: { id: assigneeId, active: true },
        select: { id: true },
      });
      if (!assignee) return fail("활성 직원을 선택해 주세요.", 400);
    }
    const task = await prisma.task.create({
      data: {
        title,
        dueDate: body.dueDate,
        assigneeId,
        createdById: staff.id,
      },
      select: { id: true, dueDate: true, assigneeId: true },
    });
    return NextResponse.json({ ok: true, task }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return fail("활성 직원을 선택해 주세요.", 400);
    }
    console.error("ERP task assign failed", error instanceof Error ? error.name : "UnknownError");
    return fail("저장하지 못했습니다. 다시 시도해 주세요.", 500);
  }
}
