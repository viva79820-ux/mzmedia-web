import "server-only";

import type { StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  canManageTags,
  cleanBody,
  cleanColor,
  cleanTagName,
  dashboardView,
  firstQuery,
  isIsoDate,
  isStaffId,
  journalView,
  normalizeMonth,
  seoulToday,
  type WorkTagView,
} from "@/lib/worklog";

export class WorklogError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Viewer = { id: string; name: string; role: StaffRole };

const tagSelect = { id: true, name: true, color: true, active: true } as const;

function tagOf(tag: WorkTagView): WorkTagView {
  return { id: tag.id, name: tag.name, color: tag.color, active: tag.active };
}

function mapLog(log: {
  id: string;
  staffId: string;
  workDate: string;
  body: string;
  staff?: { name: string };
  tags: { tag: WorkTagView }[];
}) {
  return {
    id: log.id,
    staffId: log.staffId,
    staffName: log.staff?.name ?? "",
    workDate: log.workDate,
    body: log.body,
    tags: log.tags.map((row) => tagOf(row.tag)),
  };
}

export function isMissingWorklogTable(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  return code === "P2021" || code === "P2022";
}

function monthRange(month: string) {
  return { gte: `${month}-01`, lte: `${month}-31` };
}

async function staffChoices() {
  return prisma.staff.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export async function loadJournal(viewer: Viewer, raw: { month?: string; staff?: string; day?: string }) {
  const today = seoulToday();
  const month = normalizeMonth(raw.month, today);
  const requested = isStaffId(raw.staff) ? raw.staff : undefined;
  const access = journalView(viewer, requested);
  const manageable = canManageTags(viewer.role);
  const staffOptions = viewer.role === "SUPER_ADMIN" ? await staffChoices() : null;
  const empty = {
    month,
    today,
    staffOptions,
    canManage: manageable,
    view: null as null | { staffId: string; staffName: string; canWrite: boolean },
    entries: [] as ReturnType<typeof mapLog>[],
    activeTags: [] as WorkTagView[],
    catalog: [] as WorkTagView[],
    manageTags: [] as WorkTagView[],
    templates: [] as { id: string; name: string; body: string; tags: WorkTagView[] }[],
    initialDay: null as string | null,
  };
  if (!access.ok) return { ...empty, denied: access.message };

  const subject = access.staffId === viewer.id
    ? { id: viewer.id, name: viewer.name }
    : await prisma.staff.findFirst({ where: { id: access.staffId, active: true }, select: { id: true, name: true } });
  if (!subject) return { ...empty, denied: "직원을 찾을 수 없습니다." };

  const [logs, catalog, templates] = await Promise.all([
    prisma.workLog.findMany({
      where: { staffId: subject.id, workDate: monthRange(month) },
      orderBy: [{ workDate: "asc" }, { createdAt: "asc" }],
      include: { tags: { include: { tag: { select: tagSelect } } } },
    }),
    prisma.workTag.findMany({ select: tagSelect, orderBy: { name: "asc" } }),
    access.canWrite
      ? prisma.workTemplate.findMany({
          where: { staffId: viewer.id },
          orderBy: [{ name: "asc" }, { id: "asc" }],
          include: { tags: { include: { tag: { select: tagSelect } } } },
        })
      : Promise.resolve([]),
  ]);
  const tags = catalog.map(tagOf);

  const initialDay = raw.day && raw.day.startsWith(`${month}-`) && isIsoDate(raw.day) ? raw.day : null;
  return {
    ...empty,
    denied: null as string | null,
    view: { staffId: subject.id, staffName: subject.name, canWrite: access.canWrite },
    entries: logs.map((log) => mapLog(log)),
    activeTags: tags.filter((tag) => tag.active),
    catalog: tags,
    manageTags: manageable ? tags : [],
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      body: template.body,
      tags: template.tags.map((row) => tagOf(row.tag)),
    })),
    initialDay,
  };
}

export async function loadDashboard(viewer: Viewer, raw: { month?: string; staff?: string }) {
  const today = seoulToday();
  const month = normalizeMonth(raw.month, today);
  const requested = raw.staff === "all" || !raw.staff ? undefined : isStaffId(raw.staff) ? raw.staff : undefined;
  const access = dashboardView(viewer, raw.staff && raw.staff !== "all" && !isStaffId(raw.staff) ? "invalid" : requested);
  const staffOptions = viewer.role === "SUPER_ADMIN" ? await staffChoices() : null;
  if (!access.ok) {
    return { month, today, denied: access.message, staffOptions, selected: viewer.id, entries: [] as ReturnType<typeof mapLog>[] };
  }
  if (access.staffId && access.staffId !== viewer.id) {
    const found = await prisma.staff.findFirst({ where: { id: access.staffId, active: true }, select: { id: true } });
    if (!found) {
      return { month, today, denied: "직원을 찾을 수 없습니다.", staffOptions, selected: "", entries: [] };
    }
  }
  const entries = await prisma.workLog.findMany({
    where: {
      workDate: monthRange(month),
      ...(access.staffId ? { staffId: access.staffId } : {}),
      tags: { some: {} },
    },
    orderBy: [{ workDate: "asc" }, { createdAt: "asc" }],
    include: {
      staff: { select: { name: true } },
      tags: { include: { tag: { select: tagSelect } } },
    },
  });
  return {
    month,
    today,
    denied: null as string | null,
    staffOptions,
    selected: access.staffId ?? "",
    entries: entries.map((log) => mapLog(log)),
  };
}

function tagIds(value: unknown) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !isStaffId(item))) return null;
  const ids = [...new Set(value)];
  if (ids.length < 1 || ids.length > 20) return null;
  return ids;
}

async function activeTagIds(ids: string[]) {
  const found = await prisma.workTag.findMany({
    where: { id: { in: ids }, active: true },
    select: { id: true },
  });
  if (found.length !== ids.length) throw new WorklogError("등록된 활성 프로젝트만 묶을 수 있습니다.", 400);
}

export async function createWorkLog(viewer: Viewer, input: { staffId?: unknown; workDate?: unknown; body?: unknown; tagIds?: unknown }) {
  if (typeof input.staffId === "string" && input.staffId !== viewer.id) {
    throw new WorklogError("다른 직원의 업무일지는 수정할 수 없습니다.", 403);
  }
  if (typeof input.workDate !== "string" || !isIsoDate(input.workDate)) {
    throw new WorklogError("날짜를 확인해 주세요.", 400);
  }
  if (typeof input.body !== "string") throw new WorklogError("상세 문장을 확인해 주세요.", 400);
  const body = cleanBody(input.body);
  if (body === null) throw new WorklogError("상세 문장은 4000자까지입니다.", 400);
  const ids = tagIds(input.tagIds);
  if (!ids) throw new WorklogError("태그를 한 개 이상 확정해 주세요.", 400);
  await activeTagIds(ids);
  await prisma.workLog.create({
    data: {
      staffId: viewer.id,
      workDate: input.workDate,
      body,
      tags: { create: ids.map((tagId) => ({ tagId })) },
    },
  });
}

export async function deleteWorkLog(viewer: Viewer, id: string) {
  if (!isStaffId(id)) throw new WorklogError("묶음을 찾을 수 없습니다.", 404);
  const log = await prisma.workLog.findUnique({ where: { id }, select: { staffId: true } });
  if (!log) throw new WorklogError("묶음을 찾을 수 없습니다.", 404);
  if (log.staffId !== viewer.id) throw new WorklogError("다른 직원의 업무일지는 수정할 수 없습니다.", 403);
  await prisma.workLog.delete({ where: { id } });
}

export async function createTemplate(viewer: Viewer, input: { name?: unknown; body?: unknown; tagIds?: unknown }) {
  const name = typeof input.name === "string" ? cleanTagName(input.name) : null;
  if (!name) throw new WorklogError("양식 이름을 확인해 주세요.", 400);
  if (typeof input.body !== "string") throw new WorklogError("상세 문장을 확인해 주세요.", 400);
  const body = cleanBody(input.body);
  if (body === null) throw new WorklogError("상세 문장은 4000자까지입니다.", 400);
  const ids = tagIds(input.tagIds);
  if (!ids) throw new WorklogError("양식에 프로젝트를 한 개 이상 넣어 주세요.", 400);
  await activeTagIds(ids);
  await prisma.workTemplate.create({
    data: {
      staffId: viewer.id,
      name,
      body,
      tags: { create: ids.map((tagId) => ({ tagId })) },
    },
  });
}

export async function saveWorkTag(viewer: Viewer, input: { id?: unknown; name?: unknown; color?: unknown; active?: unknown }) {
  if (!canManageTags(viewer.role)) throw new WorklogError("프로젝트는 대표와 관리자만 바꿀 수 있습니다.", 403);
  const name = typeof input.name === "string" ? cleanTagName(input.name) : null;
  const color = typeof input.color === "string" ? cleanColor(input.color) : null;
  if (!name || !color) throw new WorklogError("프로젝트 이름과 색을 확인해 주세요.", 400);
  const active = typeof input.active === "boolean" ? input.active : true;
  try {
    if (typeof input.id === "string" && input.id) {
      if (!isStaffId(input.id)) throw new WorklogError("프로젝트를 찾을 수 없습니다.", 404);
      const existing = await prisma.workTag.findUnique({ where: { id: input.id }, select: { id: true } });
      if (!existing) throw new WorklogError("프로젝트를 찾을 수 없습니다.", 404);
      await prisma.workTag.update({ where: { id: input.id }, data: { name, color, active } });
      return;
    }
    await prisma.workTag.create({ data: { name, color, active } });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code === "P2002") throw new WorklogError("같은 이름의 프로젝트가 있습니다.", 400);
    throw error;
  }
}

export function journalQuery(raw: Record<string, string | string[] | undefined>) {
  return {
    month: firstQuery(raw.month),
    staff: firstQuery(raw.staff),
    day: firstQuery(raw.day),
  };
}
