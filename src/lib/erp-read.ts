import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Prisma, StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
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
  return { where, canReadBudget: staff.role === "SUPER_ADMIN" };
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
  const { where, canReadBudget } = await estimateViewer(`/erp/estimates/${id}`);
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
    },
  });
  if (!inquiry) notFound();
  return inquiry;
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
      assignee: { select: { name: true } },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  });
  return { team, tasks };
}
