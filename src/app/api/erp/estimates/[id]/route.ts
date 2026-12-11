import { NextResponse } from "next/server";
import { Prisma, type StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { canAssignErpEstimate, erpWorkPath, parseErpDay } from "@/lib/erp-schedule";
import { isManagerPlus } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

const taskLinkFields = { id: true, dueDate: true } as const;

function message(text: string, status = 200) {
  return NextResponse.json({ message: text }, { status });
}

function linked(task: { id: string; dueDate: string }) {
  return NextResponse.json({ taskId: task.id, workHref: erpWorkPath(task.dueDate, task.id) });
}

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value) && !/\s/.test(value);
}

export async function POST(request: Request, { params }: RouteContext<"/api/erp/estimates/[id]">) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  if (!isManagerPlus(staff.role)) return message("대표 또는 PM만 변경할 수 있습니다.", 403);
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin ||
      !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return message("ERP 화면에서 다시 제출해 주세요.", 403);
  }

  const { id } = await params;
  if (!isId(id)) return message("견적을 찾을 수 없습니다.", 404);
  const body: Record<string, unknown> | null = await request.json().catch(() => null);
  if (!body) return message("요청을 확인해 주세요.", 400);
  const { action, assigneeId, reviewerId, dueDate, startDate = "" } = body;
  if (action !== "save-owner" && action !== "create-task") return message("요청을 확인해 주세요.", 400);

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize owner saves and task creation for the same estimate, including retries.
      const [inquiry] = await tx.$queryRaw<{ leadId: string | null }[]>`
        SELECT "leadId" FROM "EstimateInquiry" WHERE "id" = ${id} FOR UPDATE`;
      if (!inquiry) return message("견적을 찾을 수 없습니다.", 404);
      const existing = await tx.task.findUnique({ where: { estimateInquiryId: id }, select: taskLinkFields });
      if (existing) return linked(existing);

      if (!isId(assigneeId)) return message("담당자를 선택해 주세요.", 400);
      let details: { title: string; startDate: string; dueDate: string; reviewerId: string } | undefined;
      if (action === "create-task") {
        const title = typeof body.title === "string" ? body.title.trim() : "";
        if (!title || title.length > 100) return message("업무명을 1~100자로 입력해 주세요.", 400);
        if (typeof dueDate !== "string" || !parseErpDay(dueDate)) return message("유효한 마감일을 입력해 주세요.", 400);
        if (typeof startDate !== "string" || (startDate !== "" && !parseErpDay(startDate))) {
          return message("유효한 시작일을 입력해 주세요.", 400);
        }
        if (startDate && startDate > dueDate) return message("마감일은 시작일보다 앞설 수 없습니다.", 400);
        if (!isId(reviewerId)) return message("검수자를 선택해 주세요.", 400);
        details = { title, startDate, dueDate, reviewerId };
      }

      const candidates = await tx.$queryRaw<{ id: string; name: string; role: StaffRole }[]>`
        SELECT "id", "name", "role" FROM "Staff"
        WHERE "active" AND "id" IN (${assigneeId}, ${details?.reviewerId ?? assigneeId})
        ORDER BY "id" FOR SHARE`;
      const assignee = candidates.find((candidate) => candidate.id === assigneeId);
      if (!assignee || !canAssignErpEstimate(assignee.role)) {
        return message("활성 내부 직원(대표·PM·직원)만 담당자로 지정할 수 있습니다.", 400);
      }
      if (details && !candidates.some((candidate) => candidate.id === details.reviewerId && isManagerPlus(candidate.role))) {
        return message("활성 대표 또는 PM만 검수자로 지정할 수 있습니다.", 400);
      }

      if (inquiry.leadId) {
        // Different estimates can refer to the same lead; record actual changes only.
        const [lead] = await tx.$queryRaw<{ ownerId: string | null }[]>`
          SELECT "ownerId" FROM "Lead" WHERE "id" = ${inquiry.leadId} FOR UPDATE`;
        if (lead.ownerId !== assigneeId) {
          await tx.lead.update({
            where: { id: inquiry.leadId },
            data: {
              ownerId: assigneeId,
              updatedById: staff.id,
              activities: { create: { staffId: staff.id, body: `담당자 변경 → ${assignee.name}` } },
            },
          });
        }
      }

      if (!details) {
        return message(inquiry.leadId ? "견적 담당자를 저장했습니다."
          : "연결된 리드가 없어 담당자는 저장되지 않았습니다. 선택한 담당자로 업무를 만들 수 있습니다.");
      }

      const task = await tx.task.create({
        data: {
          ...details,
          estimateInquiryId: id,
          assigneeId,
          createdById: staff.id,
        },
        select: taskLinkFields,
      });
      return linked(task);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.task.findUnique({ where: { estimateInquiryId: id }, select: taskLinkFields });
      if (existing) return linked(existing);
    }
    console.error("ERP estimate write failed", error instanceof Error ? error.name : "UnknownError");
    return message("저장하지 못했습니다. 다시 시도해 주세요.", 500);
  }
}
