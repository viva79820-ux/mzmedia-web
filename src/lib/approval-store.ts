import "server-only";

import type { Prisma, StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  accruedLeave,
  actionLabel,
  canReadDocument,
  cleanDocumentBody,
  currentStepText,
  decideNext,
  documentTitle,
  fieldsFromLabels,
  firstQuery,
  isClientToken,
  isDocumentId,
  isIsoDate,
  countedLeaveDays,
  leaveSpanFromSnapshot,
  leaveYearChoices,
  leaveYearFacts,
  selectedLeaveYear,
  leaveWeekdays,
  listFilter,
  parseSteps,
  readFields,
  readSubmission,
  roleStepLabel,
  seoulDay,
  seoulStamp,
  seoulToday,
  statusLabel,
  stepAllows,
  submittedRange,
  type Decision,
  type StepInput,
} from "@/lib/approval";

export class ApprovalError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isMissingApprovalTable(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  return code === "P2021" || code === "P2022";
}

type Viewer = { id: string; name: string; role: StaffRole };

const staffPick = { id: true, name: true, role: true, active: true, title: true } as const;

function fail(message: string, status: number): never {
  throw new ApprovalError(message, status);
}

function asRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string") record[key] = item;
  }
  return record;
}

function stepLabel(step: { kind: string; role: string | null; staff?: { name: string } | null }, fallback = "지정된 직원") {
  if (step.kind === "ROLE") return roleStepLabel(step.role ?? "");
  return step.staff?.name || fallback;
}

async function liveStaff(tx: Prisma.TransactionClient, id: string) {
  const staff = await tx.staff.findUnique({ where: { id }, select: staffPick });
  if (!staff?.active) fail("처리할 수 없습니다.", 403);
  return staff;
}

function lineReady(
  steps: { kind: string; role: string | null; staff?: { active: boolean } | null }[],
  activeRoles: Set<string>,
) {
  if (steps.length < 1) return false;
  return steps.every((step) => {
    if (step.kind === "STAFF") return Boolean(step.staff?.active);
    if (step.kind === "ROLE") return (step.role === "MANAGER" || step.role === "SUPER_ADMIN") && activeRoles.has(step.role);
    return false;
  });
}

const leaveDocPick = {
  id: true,
  number: true,
  status: true,
  formKey: true,
  fields: true,
  values: true,
  submitterId: true,
  steps: { select: { kind: true, staffId: true, role: true } },
} as const;

// ISO 날짜는 검색 이력 재조회의 기준일이고, 그 외 값은 연도별 연차 조회다. 기준일이 없으면 현재 잔여·상신 경고는 전체 승인일이다.
export async function loadOwnLeave(viewer: { id: string; name: string }, query?: string) {
  const replayDay = query && isIsoDate(query) ? query : "";
  const today = seoulToday();
  const headlineDay = replayDay || today;
  const [staff, docs] = await Promise.all([
    prisma.staff.findUnique({ where: { id: viewer.id }, select: { name: true, title: true, hireDate: true } }),
    prisma.approvalDocument.findMany({
      where: { submitterId: viewer.id, status: "APPROVED", formKey: "leave" },
      select: leaveDocPick,
      orderBy: [{ submittedAt: "desc" }, { number: "desc" }],
    }),
  ]);
  const uses = docs.flatMap((doc) => {
    const span = leaveSpanFromSnapshot(doc);
    if (!span) return [];
    return [{ id: doc.id, number: doc.number, start: span.start, end: span.end, days: span.days, dates: span.dates, reason: span.reason }];
  });
  const hireDate = staff?.hireDate ?? "";
  const dates = uses.flatMap((row) => row.dates);
  const used = countedLeaveDays(uses.map((row) => ({
    staffId: viewer.id,
    dates: replayDay ? row.dates.filter((date) => date <= headlineDay) : row.dates,
  })));
  const accrued = accruedLeave(hireDate, headlineDay);
  const summaryYear = selectedLeaveYear(replayDay ? undefined : query, today);
  const years = leaveYearChoices(hireDate, dates, today);
  if (!years.includes(summaryYear)) years.push(summaryYear);
  years.sort((a, b) => a - b);
  return {
    name: staff?.name ?? viewer.name,
    title: staff?.title ?? "",
    hireDate,
    accrued,
    used,
    remaining: accrued === null ? null : accrued - used,
    uses: uses.map((row) => ({ id: row.id, number: row.number, start: row.start, end: row.end, days: row.days, reason: row.reason })),
    years,
    summary: leaveYearFacts(hireDate, summaryYear, today, dates, viewer.id),
  };
}

export async function approvedLeaveMarks(
  viewer: { id: string; role: string },
  people: { id: string; name: string }[],
  month: string,
) {
  if (people.length === 0) return [];
  const names = new Map(people.map((person) => [person.id, person.name]));
  const docs = await prisma.approvalDocument.findMany({
    where: { status: "APPROVED", formKey: "leave", submitterId: { in: people.map((person) => person.id) } },
    select: leaveDocPick,
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
  });
  const start = `${month}-01`;
  const end = `${month}-31`;
  const marks = new Map<string, {
    id: string;
    staffId: string;
    name: string;
    workDate: string;
    reason: string;
    documentId: string | null;
  }>();
  for (const doc of docs) {
    const span = leaveSpanFromSnapshot(doc);
    if (!span) continue;
    const readable = canReadDocument(viewer, doc);
    for (const workDate of span.dates) {
      if (workDate < start || workDate > end) continue;
      const key = `${doc.submitterId}:${workDate}`;
      const next = {
        id: key,
        staffId: doc.submitterId,
        name: names.get(doc.submitterId) ?? "직원",
        workDate,
        reason: readable ? span.reason : "",
        documentId: readable ? doc.id : null,
      };
      const prev = marks.get(key);
      if (!prev || (!prev.documentId && next.documentId)) marks.set(key, next);
    }
  }
  return [...marks.values()].sort((a, b) => a.name.localeCompare(b.name, "ko") || a.workDate.localeCompare(b.workDate));
}

export async function loadComposer(viewer: Viewer) {
  const [forms, roles, leave] = await Promise.all([
    prisma.approvalForm.findMany({
      where: { active: true },
      include: { steps: { orderBy: { order: "asc" }, include: { staff: { select: { name: true, active: true, role: true } } } } },
      orderBy: [{ builtin: "desc" }, { name: "asc" }],
    }),
    prisma.staff.findMany({ where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER"] } }, select: { role: true } }),
    loadOwnLeave(viewer),
  ]);
  const activeRoles = new Set(roles.map((row) => row.role));
  return {
    owner: viewer.role === "SUPER_ADMIN",
    staffName: leave.name,
    staffTitle: leave.title,
    balance: { accrued: leave.accrued, used: leave.used, remaining: leave.remaining },
    forms: forms
      .filter((form) => lineReady(form.steps, activeRoles))
      .map((form) => ({
        id: form.id,
        key: form.key,
        name: form.name,
        body: form.body,
        fields: readFields(form.fields),
        steps: form.steps.map((step) => ({ order: step.order, label: stepLabel(step) })),
      })),
  };
}

export async function submitApproval(viewer: Viewer, body: Record<string, unknown>) {
  const formId = typeof body.formId === "string" ? body.formId : "";
  if (!isDocumentId(formId)) fail("양식을 선택해 주세요.", 400);
  if (!isClientToken(body.clientToken)) fail("상신 요청을 확인해 주세요.", 400);
  const text = cleanDocumentBody(body.body);
  if (text === null) fail("본문은 8000자까지 적을 수 있습니다.", 400);
  const clientToken = body.clientToken;

  const existing = await prisma.approvalDocument.findUnique({
    where: { submitterId_clientToken: { submitterId: viewer.id, clientToken } },
    select: { id: true, number: true },
  });
  if (existing) return existing;

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ApprovalForm" WHERE "id" = ${formId} FOR UPDATE`;
      if (locked.length !== 1) fail("양식을 찾을 수 없습니다.", 404);
      const live = await liveStaff(tx, viewer.id);
      const form = await tx.approvalForm.findFirst({
        where: { id: formId, active: true },
        include: { steps: { orderBy: { order: "asc" }, include: { staff: { select: staffPick } } } },
      });
      if (!form) fail("상신할 수 있는 양식이 아닙니다.", 400);
      const fields = readFields(form.fields);
      if (fields.length < 1) fail("양식의 필수 항목이 없습니다.", 400);
      const roles = await tx.staff.findMany({
        where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER"] } },
        select: { role: true },
      });
      if (!lineReady(form.steps, new Set(roles.map((row) => row.role)))) {
        fail("유효한 결재선이 있는 양식만 상신할 수 있습니다.", 400);
      }
      const rank = live.title.trim();
      if (form.key === "leave" && fields.some((field) => field.label === "직급") && !rank) {
        fail("직급이 등록되어 있지 않습니다.", 400);
      }
      const values = readSubmission(fields, body.values, live.name, form.key === "leave" ? { 직급: rank } : {});
      if (typeof values === "string") fail(values, 400);
      const days = leaveWeekdays(form.key, fields, values);
      if (form.key === "leave" && fields.some((field) => field.label === "시작일" || field.label === "종료일")) {
        if (days === null || days < 1) fail("평일이 없는 기간입니다.", 400);
        values._weekdays = String(days);
      }
      const year = Number(seoulToday().slice(0, 4));
      const numbered = await tx.$queryRaw<{ next: number }[]>`
        INSERT INTO "ApprovalNumber" ("year", "next") VALUES (${year}, 1)
        ON CONFLICT ("year") DO UPDATE SET "next" = "ApprovalNumber"."next" + 1
        RETURNING "next"
      `;
      const number = `APR-${year}-${String(Number(numbered[0]?.next ?? 0)).padStart(3, "0")}`;
      const created = await tx.approvalDocument.create({
        data: {
          number,
          formKey: form.key,
          formName: form.name,
          title: documentTitle(form.key, form.name, fields, values),
          submitterId: live.id,
          fields: fields as Prisma.InputJsonValue,
          values: values as Prisma.InputJsonValue,
          body: text,
          status: "PENDING",
          currentStep: 1,
          clientToken,
          steps: {
            create: form.steps.map((step) => ({
              order: step.order,
              kind: step.kind,
              staffId: step.kind === "STAFF" ? step.staffId : null,
              role: step.kind === "ROLE" ? step.role : null,
              label: stepLabel(step),
            })),
          },
        },
        select: { id: true, number: true },
      });
      return created;
    });
  } catch (error) {
    if (error instanceof ApprovalError) throw error;
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code === "P2002") {
      const again = await prisma.approvalDocument.findUnique({
        where: { submitterId_clientToken: { submitterId: viewer.id, clientToken } },
        select: { id: true, number: true },
      });
      if (again) return again;
    }
    throw error;
  }
}

const documentInclude = {
  submitter: { select: { id: true, name: true } },
  steps: { orderBy: { order: "asc" as const } },
  actions: { orderBy: { createdAt: "asc" as const }, include: { actor: { select: { name: true } } } },
} satisfies Prisma.ApprovalDocumentInclude;

function visibleWhere(viewer: Viewer): Prisma.ApprovalDocumentWhereInput {
  const or: Prisma.ApprovalDocumentWhereInput[] = [
    { submitterId: viewer.id },
    { steps: { some: { kind: "STAFF", staffId: viewer.id } } },
  ];
  if (viewer.role === "MANAGER" || viewer.role === "SUPER_ADMIN") {
    or.push({ steps: { some: { kind: "ROLE", role: viewer.role } } });
  }
  return { OR: or };
}

function rowOf(doc: {
  id: string;
  number: string;
  formName: string;
  title: string;
  status: string;
  currentStep: number;
  submittedAt: Date;
  closedAt: Date | null;
  submitter: { name: string };
  steps: { order: number; label: string }[];
}) {
  return {
    id: doc.id,
    number: doc.number,
    formName: doc.formName,
    title: doc.title,
    submitter: doc.submitter.name,
    submittedOn: seoulDay(doc.submittedAt),
    step: currentStepText(doc.status, doc.currentStep, doc.steps),
    status: statusLabel(doc.status),
    closedOn: doc.closedAt ? seoulDay(doc.closedAt) : "—",
  };
}

export async function loadList(viewer: Viewer, params: Record<string, string | string[] | undefined>) {
  const filter = listFilter(
    {
      year: firstQuery(params.year),
      month: firstQuery(params.month),
      day: firstQuery(params.day),
      form: firstQuery(params.form),
    },
    seoulToday(),
  );
  const range = submittedRange(filter);
  const [forms, documents] = await Promise.all([
    prisma.approvalForm.findMany({ select: { key: true, name: true }, orderBy: [{ builtin: "desc" }, { name: "asc" }] }),
    prisma.approvalDocument.findMany({
      where: {
        ...visibleWhere(viewer),
        submittedAt: range,
        ...(filter.formKey ? { formKey: filter.formKey } : {}),
      },
      include: { submitter: { select: { name: true } }, steps: { select: { order: true, label: true } } },
      orderBy: [{ submittedAt: "desc" }, { number: "desc" }],
    }),
  ]);
  return { filter, forms, rows: documents.map(rowOf) };
}

// 결재 리스트의 이번 달 범위만 쓰고, 결재선에 있는 타인 문서는 빼서 본인 상신만 남긴다.
export async function loadOwnRecentApprovals(viewer: Viewer, asOf?: string) {
  const day = asOf && isIsoDate(asOf) ? asOf : seoulToday();
  const filter = listFilter({}, day);
  const documents = await prisma.approvalDocument.findMany({
    where: { submitterId: viewer.id, submittedAt: submittedRange(filter) },
    include: { submitter: { select: { name: true } }, steps: { select: { order: true, label: true } } },
    orderBy: [{ submittedAt: "desc" }, { number: "desc" }],
  });
  return { rows: documents.map(rowOf) };
}

export async function loadDetail(viewer: Viewer, id: string) {
  if (!isDocumentId(id)) return null;
  const doc = await prisma.approvalDocument.findFirst({
    where: { id, ...visibleWhere(viewer) },
    include: documentInclude,
  });
  if (!doc || !canReadDocument(viewer, doc)) return null;
  const fields = readFields(doc.fields);
  const values = asRecord(doc.values);
  const current = doc.steps.find((step) => step.order === doc.currentStep);
  const canApprove = doc.status === "PENDING" && Boolean(current && stepAllows(viewer, current));
  const canWithdraw = doc.status === "PENDING" && doc.currentStep === 1 && doc.submitterId === viewer.id;
  const outcome = doc.formKey === "resign"
    ? "최종 승인은 문서만 승인으로 둡니다. 계정은 끄지 않습니다."
    : doc.formKey === "handoff"
      ? "최종 승인은 문서만 승인으로 둡니다. 업무는 자동으로 옮기지 않습니다."
      : doc.formKey === "leave"
        ? doc.status === "APPROVED"
          ? "최종 승인된 평일이 사용 연차와 근태 달력에 반영됩니다. 반차는 없습니다."
          : "최종 승인 후에만 사용 연차와 달력에 반영됩니다. 반려·회수는 반영하지 않습니다."
        : "";
  return {
    id: doc.id,
    number: doc.number,
    formName: doc.formName,
    title: doc.title,
    submitter: doc.submitter.name,
    submittedAt: seoulStamp(doc.submittedAt),
    status: statusLabel(doc.status),
    step: currentStepText(doc.status, doc.currentStep, doc.steps),
    fields: fields.map((field) => ({ label: field.label, value: values[field.key] ?? "" })),
    weekdays: values._weekdays ?? "",
    body: doc.body,
    outcome,
    history: [
      { label: `상신 · ${doc.submitter.name}`, time: seoulStamp(doc.submittedAt), comment: "" },
      ...doc.actions.map((action) => ({
        label: `${action.stepOrder}단계 ${actionLabel(action.action)} · ${action.actor.name}`,
        time: seoulStamp(action.createdAt),
        comment: action.comment,
      })),
    ],
    canApprove,
    canWithdraw,
    isSubmitter: doc.submitterId === viewer.id,
  };
}

export async function decideApproval(viewer: Viewer, id: string, action: Decision, comment: string) {
  if (!isDocumentId(id)) fail("문서를 찾을 수 없습니다.", 404);
  const text = comment.trim();
  if (text.length > 500) fail("의견은 500자까지 적을 수 있습니다.", 400);
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ApprovalDocument" WHERE "id" = ${id} FOR UPDATE`;
    if (locked.length !== 1) fail("문서를 찾을 수 없습니다.", 404);
    const doc = await tx.approvalDocument.findUnique({ where: { id }, include: { steps: { orderBy: { order: "asc" } } } });
    if (!doc) fail("문서를 찾을 수 없습니다.", 404);
    const live = await liveStaff(tx, viewer.id);
    if (!canReadDocument(live, doc)) fail("문서를 찾을 수 없습니다.", 404);
    const current = doc.steps.find((step) => step.order === doc.currentStep);
    const next = decideNext({
      action,
      status: doc.status,
      currentStep: doc.currentStep,
      stepCount: doc.steps.length,
      isSubmitter: doc.submitterId === live.id,
      currentStepAllows: Boolean(current && stepAllows(live, current)),
    });
    if ("error" in next) fail(next.error, next.http);
    const claimed = await tx.approvalDocument.updateMany({
      where: { id, status: "PENDING", currentStep: doc.currentStep },
      data: {
        status: next.status,
        currentStep: next.currentStep,
        closedAt: next.status === "PENDING" ? null : new Date(),
      },
    });
    if (claimed.count !== 1) fail("다른 처리가 먼저 반영되었습니다.", 409);
    await tx.approvalAction.create({
      data: { documentId: id, stepOrder: doc.currentStep, actorId: live.id, action, comment: text },
    });
    return { id, status: next.status, currentStep: next.currentStep };
  });
}

export async function loadFormEditor() {
  const [forms, people, roles] = await Promise.all([
    prisma.approvalForm.findMany({
      include: { steps: { orderBy: { order: "asc" }, include: { staff: { select: { name: true, active: true } } } } },
      orderBy: [{ builtin: "desc" }, { name: "asc" }],
    }),
    prisma.staff.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    prisma.staff.findMany({ where: { active: true, role: { in: ["SUPER_ADMIN", "MANAGER"] } }, select: { role: true } }),
  ]);
  const activeRoles = new Set(roles.map((row) => row.role));
  return {
    people,
    forms: forms.map((form) => ({
      id: form.id,
      key: form.key,
      name: form.name,
      body: form.body,
      labels: readFields(form.fields).map((field) => field.label).join(", "),
      active: form.active,
      builtin: form.builtin,
      valid: lineReady(form.steps, activeRoles),
      steps: form.steps.map((step) => ({
        value: step.kind === "ROLE" ? `role:${step.role}` : `staff:${step.staffId ?? ""}`,
        label: stepLabel(step, "지정된 직원 없음"),
      })),
    })),
  };
}

function ownerOnly(viewer: Viewer) {
  if (viewer.role !== "SUPER_ADMIN") fail("양식은 대표만 저장할 수 있습니다.", 403);
}

export async function saveForm(viewer: Viewer, body: Record<string, unknown>) {
  ownerOnly(viewer);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 40) fail("양식 이름을 40자 안으로 적어 주세요.", 400);
  const template = cleanDocumentBody(body.body);
  if (template === null) fail("본문은 8000자까지 적을 수 있습니다.", 400);
  const labels = typeof body.labels === "string" ? body.labels.split(",") : [];
  const fields = fieldsFromLabels(labels);
  if (typeof fields === "string") fail(fields, 400);
  const steps = parseSteps(body.steps);
  if (typeof steps === "string") fail(steps, 400);
  const active = body.active !== false;
  const id = typeof body.id === "string" && body.id ? body.id : "";
  if (id && !isDocumentId(id)) fail("양식을 찾을 수 없습니다.", 404);

  return prisma.$transaction(async (tx) => {
    const live = await liveStaff(tx, viewer.id);
    if (live.role !== "SUPER_ADMIN") fail("양식은 대표만 저장할 수 있습니다.", 403);
    const staffIds = steps.filter((step): step is Extract<StepInput, { kind: "STAFF" }> => step.kind === "STAFF").map((step) => step.staffId);
    const activeStaff = staffIds.length
      ? await tx.staff.findMany({ where: { id: { in: staffIds }, active: true }, select: { id: true } })
      : [];
    const found = new Set(activeStaff.map((staff) => staff.id));
    if (staffIds.some((staffId) => !found.has(staffId))) fail("활성 직원만 결재 단계에 넣을 수 있습니다.", 400);
    const clash = await tx.approvalForm.findFirst({ where: { name, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (clash) fail("같은 이름의 양식이 있습니다.", 400);
    const stepRows = steps.map((step, index) => ({
      order: index + 1,
      kind: step.kind,
      staffId: step.kind === "STAFF" ? step.staffId : null,
      role: step.kind === "ROLE" ? step.role : null,
    }));
    const data = {
      name,
      body: template,
      fields: fields as Prisma.InputJsonValue,
      active,
    };
    if (!id) {
      const created = await tx.approvalForm.create({
        data: { ...data, key: `custom-${crypto.randomUUID()}`, steps: { create: stepRows } },
        select: { id: true },
      });
      return created;
    }
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ApprovalForm" WHERE "id" = ${id} FOR UPDATE`;
    if (locked.length !== 1) fail("양식을 찾을 수 없습니다.", 404);
    await tx.approvalFormStep.deleteMany({ where: { formId: id } });
    await tx.approvalForm.update({ where: { id }, data: { ...data, steps: { create: stepRows } } });
    return { id };
  });
}

export function decisionFrom(value: unknown): Decision | null {
  if (value === "approve") return "APPROVE";
  if (value === "reject") return "REJECT";
  if (value === "withdraw") return "WITHDRAW";
  return null;
}
