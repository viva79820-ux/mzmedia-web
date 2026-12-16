import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Prisma, StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { erpMonthWindow, erpReviewProgress } from "@/lib/erp-schedule";
import { isManagerPlus } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

export const getErpStaff = cache(getSessionStaff);

export async function requireErpStaff(path: string) {
  const staff = await getErpStaff();
  if (!staff) redirect(`/os/login?${new URLSearchParams({ next: path })}`);
  return staff;
}

export function canReadEstimates(role: StaffRole) {
  return isManagerPlus(role) || role === "EMPLOYEE";
}

async function estimateViewer(path: string) {
  const staff = await requireErpStaff(path);
  if (staff.role === "ACCOUNTING") redirect("/erp");
  if (!canReadEstimates(staff.role)) notFound();
  const where: Prisma.EstimateInquiryWhereInput =
    staff.role === "EMPLOYEE" ? { lead: { ownerId: staff.id } } : {};
  return { where, staff, canReadBudget: staff.role === "SUPER_ADMIN" };
}

const estimateSummary = {
  id: true,
  companyName: true,
  serviceName: true,
  status: true,
  createdAt: true,
  // Lead.memo may also contain the submitted budget. Select only the owner name.
  lead: { select: { owner: { select: { name: true } } } },
} satisfies Prisma.EstimateInquirySelect;

export async function readErpEstimates() {
  const { where } = await estimateViewer("/erp/estimates");
  return prisma.estimateInquiry.findMany({
    where,
    select: estimateSummary,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export async function readErpEstimate(id: string) {
  if (!/^[\w-]{1,128}$/.test(id) || /\s/.test(id)) notFound();
  const { where, staff, canReadBudget } = await estimateViewer(`/erp/estimates/${id}`);
  const canManage = isManagerPlus(staff.role);
  const inquiry = await prisma.estimateInquiry.findFirst({
    where: { ...where, id },
    select: {
      ...estimateSummary,
      contactName: true,
      email: true,
      phone: true,
      dueDate: true,
      message: true,
      budgetLabel: canReadBudget,
      lead: { select: { owner: { select: { id: true, name: true } } } },
      task: { select: { id: true, title: true, dueDate: true, assigneeId: true, assignee: { select: { name: true } } } },
    },
  });
  if (!inquiry) notFound();
  const task = inquiry.task && (canManage || inquiry.task.assigneeId === staff.id) ? inquiry.task : null;
  const candidates = canManage && !task ? await prisma.staff.findMany({
    where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] } },
    select: { id: true, name: true, role: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  }) : [];
  return { inquiry, task, candidates, canManage };
}

export async function readErpWork(firstDay: string, nextWeek: string, path: string) {
  const staff = await requireErpStaff(path);
  if (staff.role === "ACCOUNTING") redirect("/erp");
  const team = isManagerPlus(staff.role);
  const tasks = await prisma.task.findMany({
    where: {
      ...(!team ? { assigneeId: staff.id } : {}),
      OR: [
        { dueDate: { gte: firstDay, lt: nextWeek } },
        { dueDate: "" },
        ...(team ? [{ assigneeId: null }] : []),
      ],
    },
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      startDate: true,
      dueDate: true,
      assigneeId: true,
      reviewerId: true,
      resultNote: true,
      assignee: { select: { name: true, title: true, department: true } },
      project: { select: { id: true, name: true } },
      reviewer: { select: { name: true, active: true, role: true } },
      estimateInquiry: { select: { id: true, lead: { select: { ownerId: true } } } },
      reviewEvents: { orderBy: { seq: "desc" }, select: { seq: true, action: true } },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
  const assignees = team ? await prisma.staff.findMany({
    where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] } },
    select: { id: true, name: true, title: true, department: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  }) : [];
  const viewer = team ? null : await prisma.staff.findUnique({
    where: { id: staff.id },
    select: { title: true, department: true },
  });
  const month = erpMonthWindow(firstDay);
  const monthCounts = month ? await prisma.task.groupBy({
    by: ["assigneeId"],
    where: {
      dueDate: { gte: month.start, lt: month.end },
      ...(team ? {} : { assigneeId: staff.id }),
    },
    _count: { _all: true },
  }) : [];
  return {
    team,
    staff,
    assignees,
    viewerTitle: viewer?.title ?? "",
    viewerDepartment: viewer?.department ?? "",
    monthLabel: month?.label ?? "",
    monthCounts: monthCounts.flatMap((row) => row.assigneeId ? [{ id: row.assigneeId, count: row._count._all }] : []),
    tasks: tasks.map(({ estimateInquiry, reviewEvents, ...task }) => ({
      ...task,
      linked: Boolean(estimateInquiry),
      ...erpReviewProgress(reviewEvents),
      sourceId: estimateInquiry && (team || (staff.role === "EMPLOYEE" && estimateInquiry.lead?.ownerId === staff.id))
        ? estimateInquiry.id : null,
    })),
  };
}

export function readErpReviewerCandidates() {
  return prisma.staff.findMany({
    where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER"] } },
    select: { id: true, name: true, role: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

// Callers pass a task taken from readErpWork, which already applied the viewer's task scope.
export function readErpTaskHistory(taskId: string) {
  return prisma.taskReviewEvent.findMany({
    where: { taskId },
    orderBy: { seq: "asc" },
    select: { id: true, action: true, body: true, createdAt: true, staff: { select: { name: true } } },
  });
}
