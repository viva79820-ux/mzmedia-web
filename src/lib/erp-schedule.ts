import type { StaffRole } from "@/generated/prisma/client";
import { isManagerPlus } from "@/lib/os";

export function canAssignErpEstimate(role: StaffRole) {
  return isManagerPlus(role) || role === "EMPLOYEE";
}

export function parseErpDay(value: unknown) {
  if (typeof value !== "string" || value.length !== 10 || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) return date;
}

export function erpWorkPath(week?: string, task?: string) {
  const query = new URLSearchParams();
  if (week) query.set("week", week);
  if (task) query.set("task", task);
  return query.size ? `/erp/work?${query}` : "/erp/work";
}
