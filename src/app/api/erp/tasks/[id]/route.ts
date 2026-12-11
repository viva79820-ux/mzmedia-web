import { NextResponse } from "next/server";
import { Prisma, type StaffRole, type TaskStatus } from "@/generated/prisma/client";
import { seoulDateKey } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import {
  ERP_REVIEW_ACTIONS,
  ERP_REVIEW_TEXT_MAX,
  canChangeErpReviewer,
  erpReviewProgress,
  hasErpReviewer,
  isErpReviewRole,
  isErpReviewState,
  isErpReviewerChangeState,
  type ErpReviewAction,
  type ErpReviewTask,
} from "@/lib/erp-schedule";
import { isManagerPlus, TASK_STATUS_LABEL } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

const STALE = "이미 처리된 업무입니다. 최신 상태를 확인해 주세요.";

type Staff = NonNullable<Awaited<ReturnType<typeof getSessionStaff>>>;

function message(text: string, status = 200) {
  return NextResponse.json({ message: text }, { status });
}

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value) && !/\s/.test(value);
}

const outcome = {
  submit: { status: "REVIEW", event: "SUBMIT", done: "결과를 제출했습니다. 검수를 기다립니다." },
  "request-changes": { status: "IN_PROGRESS", event: "REQUEST_CHANGES", done: "수정 요청을 보냈습니다." },
  approve: { status: "DONE", event: "APPROVE", done: "승인하고 완료 처리했습니다." },
} as const;

// Row lock serializes every review write on the same task; the (taskId, seq) key backs it up.
async function lockTask(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<{
    status: TaskStatus;
    assigneeId: string | null;
    reviewerId: string | null;
    estimateInquiryId: string | null;
    reviewerName: string | null;
    reviewerActive: boolean | null;
    reviewerRole: StaffRole | null;
  }[]>`
    SELECT t."status", t."assigneeId", t."reviewerId", t."estimateInquiryId",
           r."name" AS "reviewerName", r."active" AS "reviewerActive", r."role" AS "reviewerRole"
    FROM "Task" t LEFT JOIN "Staff" r ON r."id" = t."reviewerId"
    WHERE t."id" = ${id} FOR UPDATE OF t`;
  if (!row?.estimateInquiryId) return;
  const events = await tx.taskReviewEvent.findMany({
    where: { taskId: id },
    orderBy: { seq: "desc" },
    select: { seq: true, action: true },
  });
  const { lastSeq, lastAction } = erpReviewProgress(events);
  const task: ErpReviewTask = {
    linked: true,
    status: row.status,
    assigneeId: row.assigneeId,
    reviewerId: row.reviewerId,
    reviewer: row.reviewerRole && { active: Boolean(row.reviewerActive), role: row.reviewerRole },
    lastAction,
  };
  return { task, seq: lastSeq, reviewerName: row.reviewerName };
}

const NOT_FOUND = "ERP에서 처리할 수 있는 업무를 찾지 못했습니다.";

function failed(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return message(STALE, 409);
  console.error("ERP task review write failed", error instanceof Error ? error.name : "UnknownError");
  return message("저장하지 못했습니다. 다시 시도해 주세요.", 500);
}

async function changeReviewer(staff: Staff, id: string, reviewerId: string, lastSeq: number) {
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockTask(tx, id);
      if (!locked) return message(NOT_FOUND, 404);
      const { task, seq, reviewerName } = locked;
      if (!canChangeErpReviewer(staff, task)) return message("대표 또는 PM만 검수자를 변경할 수 있습니다.", 403);
      if (seq !== lastSeq) return message(STALE, 409);
      if (!isErpReviewerChangeState(task)) {
        return message(`현재 상태(${TASK_STATUS_LABEL[task.status]})에서는 검수자를 변경할 수 없습니다.`, 409);
      }
      if (reviewerId === task.reviewerId) return message("현재 검수자와 다른 대표·PM을 선택해 주세요.", 400);
      const [reviewer] = await tx.$queryRaw<{ name: string; role: StaffRole }[]>`
        SELECT "name", "role" FROM "Staff" WHERE "active" AND "id" = ${reviewerId} FOR SHARE`;
      if (!reviewer || !isManagerPlus(reviewer.role)) {
        return message("활성 대표 또는 PM만 검수자로 지정할 수 있습니다.", 400);
      }

      await tx.task.update({ where: { id }, data: { reviewerId } });
      await tx.taskReviewEvent.create({
        data: {
          taskId: id,
          seq: seq + 1,
          staffId: staff.id,
          action: "CHANGE_REVIEWER",
          body: `${reviewerName ?? "미지정"} → ${reviewer.name}`,
        },
      });
      return NextResponse.json({ message: `검수자를 ${reviewer.name}(으)로 변경했습니다.`, status: task.status });
    });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/erp/tasks/[id]">) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin ||
      !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return message("ERP 화면에서 다시 제출해 주세요.", 403);
  }

  const { id } = await params;
  if (!isId(id)) return message("업무를 찾을 수 없습니다.", 404);
  const body: Record<string, unknown> | null = await request.json().catch(() => null);
  const action = body?.action as ErpReviewAction | "change-reviewer";
  const lastSeq = body?.lastSeq;
  if (!body || (action !== "change-reviewer" && !ERP_REVIEW_ACTIONS.includes(action)) ||
      !Number.isSafeInteger(lastSeq) || (lastSeq as number) < 0) {
    return message("요청을 확인해 주세요.", 400);
  }
  if (action === "change-reviewer") {
    if (!isManagerPlus(staff.role)) return message("대표 또는 PM만 검수자를 변경할 수 있습니다.", 403);
    if (!isId(body.reviewerId)) return message("새 검수자를 선택해 주세요.", 400);
    return changeReviewer(staff, id, body.reviewerId, lastSeq as number);
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length > ERP_REVIEW_TEXT_MAX) return message(`${ERP_REVIEW_TEXT_MAX}자 이내로 입력해 주세요.`, 400);
  if (!text && action === "submit") return message("결과 메모를 입력해 주세요.", 400);
  if (!text && action === "request-changes") return message("수정할 부분을 의견으로 입력해 주세요.", 400);

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockTask(tx, id);
      if (!locked) return message(NOT_FOUND, 404);
      const { task, seq } = locked;
      if (!isErpReviewRole(staff, task, action)) {
        return message(action === "submit" ? "이 업무의 담당자만 결과를 제출할 수 있습니다."
          : "이 업무에 지정된 검수자(대표·PM)만 처리할 수 있습니다.", 403);
      }
      if (seq !== lastSeq) return message(STALE, 409);
      if (!isErpReviewState(task, action)) {
        if (action === "submit" && !hasErpReviewer(task) && (task.status === "TODO" || task.status === "IN_PROGRESS")) {
          return message("활성 대표·PM 검수자가 지정되지 않아 제출할 수 없습니다. 대표·PM에게 검수자 변경을 요청해 주세요.", 409);
        }
        return message(`현재 상태(${TASK_STATUS_LABEL[task.status]})에서는 처리할 수 없습니다. 최신 상태를 확인해 주세요.`, 409);
      }

      const next = outcome[action];
      await tx.task.update({
        where: { id },
        data: {
          status: next.status,
          ...(action === "submit" ? { resultNote: text } : {}),
          ...(action === "approve" ? { completedAt: seoulDateKey(), progress: 100 } : {}),
        },
      });
      await tx.taskReviewEvent.create({
        data: { taskId: id, seq: seq + 1, staffId: staff.id, action: next.event, body: text },
      });
      return NextResponse.json({ message: next.done, status: next.status });
    });
  } catch (error) {
    return failed(error);
  }
}
