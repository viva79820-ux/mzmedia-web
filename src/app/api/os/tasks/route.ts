import { NextResponse } from "next/server";
import { Prisma, type TaskPriority, type TaskStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { pageAllowed } from "@/lib/erp-access";
import { parseErpDay } from "@/lib/erp-schedule";
import { canSeeAllRecords, isFreelancer, isManagerPlus, todayKey } from "@/lib/os";
import { requireStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

const STATUSES = new Set(["TODO", "IN_PROGRESS", "REVIEW", "DONE", "HOLD"]);
const PRIORITIES = new Set(["LOW", "MEDIUM", "HIGH", "URGENT"]);

const taskView = {
  id: true,
  title: true,
  status: true,
  priority: true,
  dueDate: true,
  progress: true,
  project: { select: { name: true } },
  assignee: { select: { name: true } },
} as const;

function fail(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHORIZED") {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  console.error(error);
  return NextResponse.json({ ok: false }, { status: 500 });
}

function denied(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

function sameOriginJson(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return request.headers.get("origin") === origin
    && /^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "");
}

function isId(value: string) {
  return /^[\w-]{1,128}$/.test(value) && !/\s/.test(value);
}

function dueValue(value: unknown) {
  if (value === undefined || value === null) return "";
  return String(value);
}

async function activeAssignee(id: string) {
  return prisma.staff.findFirst({
    where: { id, active: true },
    select: { id: true },
  });
}

export async function GET(request: Request) {
  try {
    const staff = await requireStaff();
    if (!(await pageAllowed(staff.role, "/os/tasks"))) {
      return denied("이 화면을 열 수 없습니다.", 403);
    }
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "mine";
    const where =
      scope === "all" && canSeeAllRecords(staff) && !isFreelancer(staff)
        ? {}
        : { assigneeId: staff.id };

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [{ status: "asc" }, { dueDate: "asc" }],
      select: taskView,
      take: 400,
    });
    return NextResponse.json({ tasks, today: todayKey() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const staff = await requireStaff();
    if (!(await pageAllowed(staff.role, "/os/tasks"))) {
      return denied("이 화면을 열 수 없습니다.", 403);
    }
    if (!sameOriginJson(request)) return denied("업무 화면에서 다시 시도해 주세요.", 403);
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) return denied("요청을 확인해 주세요.", 400);
    const title = String(body.title ?? "").trim();
    if (!title) return denied("업무명은 필수입니다.", 400);
    const dueDate = dueValue(body.dueDate);
    if (dueDate !== "" && !parseErpDay(dueDate)) {
      return denied("마감일은 비우거나 YYYY-MM-DD로 입력해 주세요.", 400);
    }
    const assigneeId = body.assigneeId ? String(body.assigneeId) : staff.id;
    if (assigneeId !== staff.id) {
      if (!isManagerPlus(staff.role)) {
        return denied("다른 직원에게는 대표 또는 PM만 배정할 수 있습니다.", 403);
      }
      if (!isId(assigneeId) || !(await activeAssignee(assigneeId))) {
        return denied("활성 직원을 선택해 주세요.", 400);
      }
    }
    const task = await prisma.task.create({
      data: {
        title,
        description: String(body.description ?? ""),
        projectId: body.projectId ? String(body.projectId) : null,
        assigneeId,
        createdById: staff.id,
        priority: PRIORITIES.has(String(body.priority))
          ? (String(body.priority) as TaskPriority)
          : "MEDIUM",
        status: STATUSES.has(String(body.status))
          ? (String(body.status) as TaskStatus)
          : "TODO",
        progress: Number(body.progress ?? 0) || 0,
        startDate: String(body.startDate ?? ""),
        dueDate,
        memo: String(body.memo ?? ""),
      },
    });
    return NextResponse.json({ ok: true, task });
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const staff = await requireStaff();
    if (!(await pageAllowed(staff.role, "/os/tasks"))) {
      return denied("이 화면을 열 수 없습니다.", 403);
    }
    if (!sameOriginJson(request)) return denied("업무 화면에서 다시 시도해 주세요.", 403);
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) return denied("요청을 확인해 주세요.", 400);
    const id = String(body.id ?? "");
    if (!id) return NextResponse.json({ ok: false }, { status: 400 });
    const data: Record<string, unknown> = {};
    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (!title) return denied("업무명은 필수입니다.", 400);
      data.title = title;
    }
    if (body.description !== undefined) data.description = String(body.description);
    if (body.status !== undefined && STATUSES.has(String(body.status))) {
      data.status = String(body.status) as TaskStatus;
      if (body.status === "DONE") {
        data.completedAt = todayKey();
        data.progress = 100;
      }
    }
    if (body.priority !== undefined && PRIORITIES.has(String(body.priority))) {
      data.priority = String(body.priority) as TaskPriority;
    }
    if (body.progress !== undefined) {
      data.progress = Math.min(100, Math.max(0, Number(body.progress) || 0));
    }
    if (body.dueDate !== undefined) {
      const dueDate = String(body.dueDate);
      if (dueDate !== "" && !parseErpDay(dueDate)) {
        return denied("마감일은 비우거나 YYYY-MM-DD로 입력해 주세요.", 400);
      }
      data.dueDate = dueDate;
    }
    if (body.assigneeId !== undefined) {
      const assigneeId = body.assigneeId ? String(body.assigneeId) : null;
      if (!isManagerPlus(staff.role)) {
        if (assigneeId !== staff.id) return denied("본인 업무만 변경할 수 있습니다.", 403);
      } else if (assigneeId && (!isId(assigneeId) || !(await activeAssignee(assigneeId)))) {
        return denied("활성 직원을 선택해 주세요.", 400);
      }
      data.assigneeId = assigneeId;
    }
    if (body.resultNote !== undefined) data.resultNote = String(body.resultNote);
    if (body.memo !== undefined) data.memo = String(body.memo);
    if (body.projectId !== undefined) {
      data.projectId = body.projectId ? String(body.projectId) : null;
    }

    // Estimate-linked tasks must use ERP writes so legacy edits cannot bypass ERP rules.
    const task = await prisma.task.update({
      where: {
        id,
        AND: {
          estimateInquiryId: null,
          ...(isManagerPlus(staff.role) ? {} : { assigneeId: staff.id }),
        },
      },
      data,
    });
    return NextResponse.json({ ok: true, task });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ ok: false, message: "이 화면에서 수정할 수 있는 업무를 찾지 못했습니다." }, { status: 404 });
    }
    return fail(error);
  }
}
