import type { StaffRole, TaskReviewAction, TaskStatus } from "@/generated/prisma/client";
import { isManagerPlus } from "@/lib/os";

export function canAssignErpEstimate(role: StaffRole) {
  return isManagerPlus(role) || role === "EMPLOYEE";
}

export const ERP_REVIEW_TEXT_MAX = 1000;
export const ERP_REVIEW_ACTIONS = ["submit", "request-changes", "approve"] as const;
export type ErpReviewAction = (typeof ERP_REVIEW_ACTIONS)[number];

export type ErpReviewTask = {
  linked: boolean;
  status: TaskStatus;
  assigneeId: string | null;
  reviewerId: string | null;
  reviewer: { active: boolean; role: StaffRole } | null;
  lastAction: TaskReviewAction | null;
};

type Actor = { id: string; role: StaffRole };

export function isErpReviewRole(actor: Actor, task: ErpReviewTask, action: ErpReviewAction) {
  if (!task.linked) return false;
  return action === "submit"
    ? actor.id === task.assigneeId && canAssignErpEstimate(actor.role)
    : actor.id === task.reviewerId && isManagerPlus(actor.role);
}

export function hasErpReviewer(task: ErpReviewTask) {
  return Boolean(task.reviewer?.active && isManagerPlus(task.reviewer.role));
}

// Review needs a submitted result, so REVIEW rows without a SUBMIT event are never approved implicitly.
export function isErpReviewState(task: ErpReviewTask, action: ErpReviewAction) {
  return action === "submit"
    ? (task.status === "TODO" || task.status === "IN_PROGRESS") && hasErpReviewer(task)
    : task.status === "REVIEW" && task.lastAction === "SUBMIT";
}

export function erpReviewActions(actor: Actor, task: ErpReviewTask) {
  return ERP_REVIEW_ACTIONS.filter((action) => isErpReviewRole(actor, task, action) && isErpReviewState(task, action));
}

// Events are newest first. A reviewer change keeps the review step, so it never decides the state.
export function erpReviewProgress(events: { seq: number; action: TaskReviewAction }[]) {
  return {
    lastSeq: events[0]?.seq ?? 0,
    lastAction: events.find((event) => event.action !== "CHANGE_REVIEWER")?.action ?? null,
  };
}

export function canChangeErpReviewer(actor: Actor, task: Pick<ErpReviewTask, "linked">) {
  return task.linked && isManagerPlus(actor.role);
}

export function isErpReviewerChangeState(task: Pick<ErpReviewTask, "status">) {
  return task.status === "TODO" || task.status === "IN_PROGRESS" || task.status === "REVIEW";
}

export function isErpRevision(task: Pick<ErpReviewTask, "status" | "lastAction">) {
  return task.status === "IN_PROGRESS" && task.lastAction === "REQUEST_CHANGES";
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
