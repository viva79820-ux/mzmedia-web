import "server-only";

import { Prisma, type StaffRole } from "@/generated/prisma/client";
import { parseCompanyEmail } from "@/lib/company-mail";
import { prisma } from "@/lib/db";
import { ACCESS_GROUP_LABEL, accessGroup } from "@/lib/erp-access";
import {
  SCHEDULES,
  attendanceLine,
  clocksOn,
  completedMinutes,
  formatHours,
  formatStamp,
  formatWhen,
  isHm,
  seoulDate,
  seoulStamp,
  WAIVER_START,
  workMath,
  type ScheduleKind,
} from "@/lib/erp-attendance-calc";
import { approvedLeaveMarks } from "@/lib/approval-store";
import { isManagerPlus } from "@/lib/os";

export type Result = { ok: true; message: string } | { ok: false; status: number; message: string };

/** Clock-in stays off unless this server is explicitly switched to ERP. */
export function erpAttendanceInput() {
  return process.env.ERP_ATTENDANCE_SOURCE === "erp";
}

const fail = (status: number, message: string): Result => ({ ok: false, status, message });
const done = (message: string): Result => ({ ok: true, message });

const ROLES = new Set<StaffRole>(["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER", "ACCOUNTING"]);

function isUnique(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function isRecordId(value: string) {
  return /^[\w-]{1,128}$/.test(value) && !/\s/.test(value);
}

function isDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

type Viewer = { id: string; role: StaffRole };

function correctionText(row: {
  workDate: string;
  beforeIn: Date;
  beforeOut: Date | null;
  afterIn: Date;
  afterOut: Date | null;
  beforeBreak: number | null;
  afterBreak: number | null;
  setsBreak: boolean;
  kind: "DIRECT" | "REQUEST";
  status: "PENDING" | "APPLIED" | "REJECTED";
  requestedName: string;
  processedName: string | null;
  processedAt: Date | null;
  createdAt: Date;
}) {
  const before = `${formatWhen(row.beforeIn, row.workDate)}–${row.beforeOut ? formatWhen(row.beforeOut, row.workDate) : "미퇴근"}`;
  const after = `${formatWhen(row.afterIn, row.workDate)}–${row.afterOut ? formatWhen(row.afterOut, row.workDate) : "미퇴근"}`;
  const breakNote = row.setsBreak ? ` · 휴게 ${row.beforeBreak ?? "예정"}분 → ${row.afterBreak ?? "예정"}분` : "";
  const when = formatStamp(row.processedAt ?? row.createdAt);
  if (row.kind === "DIRECT") return `직접 수정 · 원래 ${before} → ${after}${breakNote} · ${row.processedName ?? row.requestedName} · ${when}`;
  if (row.status === "PENDING") return `정정 요청 · 원래 ${before} → ${after}${breakNote} · ${row.requestedName} · ${when}`;
  const verb = row.status === "APPLIED" ? "승인" : "반려";
  return `정정 ${verb} · 원래 ${before} → ${after}${breakNote} · 처리 ${row.processedName ?? "—"} · ${when}`;
}

export async function readCalendar(viewer: Viewer, month: string, now = new Date()) {
  const team = isManagerPlus(viewer.role);
  const people = await prisma.staff.findMany({
    where: team ? { active: true } : { id: viewer.id },
    select: {
      id: true,
      name: true,
      title: true,
      email: true,
      photoUrl: true,
      workSchedule: true,
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const ids = people.map((person) => person.id);
  const records = ids.length === 0 ? [] : await prisma.attendanceDay.findMany({
    where: {
      staffId: { in: ids },
      OR: [
        { workDate: { gte: `${month}-01`, lte: `${month}-31` } },
        { clockOutAt: null },
      ],
    },
    orderBy: [{ workDate: "asc" }, { clockInAt: "asc" }],
    include: {
      corrections: {
        orderBy: { createdAt: "asc" },
        include: {
          requestedBy: { select: { name: true } },
          processedBy: { select: { name: true } },
        },
      },
    },
  });
  const dates = [...new Set(records.map((record) => record.workDate))];
  const waivers = dates.length === 0 ? [] : await prisma.attendanceWaiver.findMany({
    where: { staffId: { in: ids }, workDate: { in: dates } },
  });
  const waiverByKey = new Map(waivers.map((waiver) => [`${waiver.staffId}:${waiver.workDate}`, waiver]));
  const nameById = new Map(people.map((person) => [person.id, person.name]));
  const scheduleById = new Map(people.map((person) => [person.id, person.workSchedule]));
  const entries = records.map((record) => {
    const waiver = waiverByKey.get(`${record.staffId}:${record.workDate}`);
    const waiverActive = Boolean(waiver && !waiver.withdrawnAt);
    const math = workMath({
      schedule: scheduleById.get(record.staffId) ?? "FULL",
      clockIn: record.clockInAt,
      clockOut: record.clockOutAt,
      now,
      workDate: record.workDate,
      breakStart: record.breakStart,
      breakEnd: record.breakEnd,
      breakOverride: record.breakOverride,
      waiverActive,
    });
    const name = nameById.get(record.staffId) ?? "직원";
    const clockIn = formatWhen(record.clockInAt, record.workDate);
    const clockOut = record.clockOutAt ? formatWhen(record.clockOutAt, record.workDate) : null;
    return {
      id: record.id,
      staffId: record.staffId,
      name,
      workDate: record.workDate,
      schedule: scheduleById.get(record.staffId) ?? "FULL",
      line: attendanceLine(name, math, clockIn, clockOut),
      open: math.open,
      workMinutes: math.workMinutes,
      breakMinutes: math.breakMinutes,
      waiverApplied: math.waiverApplied,
      waiverActive,
      waiverAt: waiver && !waiver.withdrawnAt ? formatStamp(waiver.requestedAt) : null,
      needsReview: math.needsReview,
      reviewReason: math.reviewReason,
      clockIn,
      clockOut,
      inValue: seoulStamp(record.clockInAt).time,
      outValue: record.clockOutAt ? seoulStamp(record.clockOutAt).time : "",
      breakStart: record.breakStart,
      breakEnd: record.breakEnd,
      corrections: record.corrections.map((correction) => ({
        id: correction.id,
        pending: correction.status === "PENDING",
        summary: correctionText({
          workDate: record.workDate,
          beforeIn: correction.beforeIn,
          beforeOut: correction.beforeOut,
          afterIn: correction.afterIn,
          afterOut: correction.afterOut,
          beforeBreak: correction.beforeBreak,
          afterBreak: correction.afterBreak,
          setsBreak: correction.setsBreak,
          kind: correction.kind,
          status: correction.status,
          requestedName: correction.requestedBy.name,
          processedName: correction.processedBy?.name ?? null,
          processedAt: correction.processedAt,
          createdAt: correction.createdAt,
        }),
      })),
    };
  });
  const self = people.find((person) => person.id === viewer.id) ?? null;
  const today = seoulDate(now);
  const own = entries.filter((entry) => entry.staffId === viewer.id);
  const open = own.find((entry) => entry.open) ?? null;
  const todayEntry = own.find((entry) => entry.workDate === today) ?? null;
  let leaves: Awaited<ReturnType<typeof approvedLeaveMarks>> = [];
  try {
    leaves = await approvedLeaveMarks(viewer, people.map((person) => ({ id: person.id, name: person.name })), month);
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code !== "P2021" && code !== "P2022") throw error;
  }
  const leaveToday = leaves.some((mark) => mark.staffId === viewer.id && mark.workDate === today);
  return {
    team,
    month,
    today,
    people,
    entries,
    leaves,
    completedMinutes: completedMinutes(entries.filter((entry) => entry.workDate.startsWith(month))),
    self: self && {
      name: self.name,
      title: self.title,
      email: self.email,
      photoUrl: self.photoUrl,
      schedule: self.workSchedule,
      scheduleLabel: `${SCHEDULES[self.workSchedule].label} ${SCHEDULES[self.workSchedule].start}–${SCHEDULES[self.workSchedule].end}`,
      status: open ? "로그인" as const : leaveToday && !todayEntry ? "휴가" as const : "로그오프" as const,
      openWorkDate: open?.workDate ?? null,
      canIn: !open && !todayEntry,
      canOut: Boolean(open),
      todayEntry,
    },
  };
}

export async function clockIn(staffId: string, at = new Date()): Promise<Result> {
  const workDate = seoulDate(at);
  try {
    return await prisma.$transaction(async (tx) => {
      const open = await tx.attendanceDay.findFirst({
        where: { staffId, clockOutAt: null },
        select: { id: true },
      });
      if (open) return fail(409, "퇴근하지 않은 출근이 있어 새 기록을 만들지 않습니다.");
      const same = await tx.attendanceDay.findUnique({
        where: { staffId_workDate: { staffId, workDate } },
        select: { id: true },
      });
      if (same) return fail(409, "이날 출근은 이미 기록되어 있습니다.");
      await tx.attendanceDay.create({ data: { staffId, workDate, clockInAt: at } });
      return done("출근을 기록했습니다.");
    });
  } catch (error) {
    if (isUnique(error)) return fail(409, "이날 출근은 이미 기록되어 있습니다.");
    throw error;
  }
}

export async function clockOut(staffId: string, at = new Date()): Promise<Result> {
  return prisma.$transaction(async (tx) => {
    const open = await tx.attendanceDay.findFirst({
      where: { staffId, clockOutAt: null },
      orderBy: { clockInAt: "desc" },
    });
    if (!open) return fail(409, "퇴근할 출근 기록이 없습니다.");
    if (at.getTime() <= open.clockInAt.getTime()) return fail(400, "퇴근 시각이 출근보다 이릅니다.");
    const updated = await tx.attendanceDay.updateMany({
      where: { id: open.id, clockOutAt: null },
      data: { clockOutAt: at },
    });
    if (updated.count !== 1) return fail(409, "이미 퇴근 기록이 있습니다.");
    return done("퇴근을 출근일에 기록했습니다.");
  });
}

async function ownDay(staffId: string, dayId: string) {
  if (!isRecordId(dayId)) return null;
  const day = await prisma.attendanceDay.findUnique({
    where: { id: dayId },
    include: { staff: { select: { workSchedule: true } } },
  });
  if (!day || day.staffId !== staffId) return null;
  return day;
}

export async function recordBreak(staffId: string, dayId: string, start: string, end: string): Promise<Result> {
  if (!isHm(start) || !isHm(end) || start === end) return fail(400, "휴게 시작과 끝을 확인해 주세요.");
  const day = await ownDay(staffId, dayId);
  if (!day) return fail(403, "본인 기록만 휴게를 적을 수 있습니다.");
  if (day.staff.workSchedule === "FULL") return fail(400, "풀타임 휴게가 다르면 정정으로 남깁니다.");
  await prisma.attendanceDay.update({ where: { id: day.id }, data: { breakStart: start, breakEnd: end } });
  return done("실제 휴게를 기록했습니다.");
}

export async function requestWaiver(staffId: string, workDate: string, at = new Date()): Promise<Result> {
  if (!isDay(workDate)) return fail(400, "날짜를 확인해 주세요.");
  const staff = await prisma.staff.findUnique({ where: { id: staffId }, select: { workSchedule: true } });
  if (!staff) return fail(404, "사원을 찾을 수 없습니다.");
  if (staff.workSchedule === "FULL") return fail(400, "풀타임 근무에는 휴게 미이용 요청을 두지 않습니다.");
  if (workDate < WAIVER_START) return fail(400, "휴게 미이용은 2026-12-10부터 요청할 수 있습니다.");
  if (seoulDate(at) !== workDate) return fail(400, "휴게 미이용은 그날 근무 중에만 요청할 수 있습니다.");
  const day = await prisma.attendanceDay.findUnique({
    where: { staffId_workDate: { staffId, workDate } },
    select: { clockOutAt: true },
  });
  if (!day) return fail(400, "출근 중인 날에만 휴게 미이용을 요청할 수 있습니다.");
  if (day.clockOutAt) return fail(400, "퇴근한 뒤에는 휴게 미이용을 새로 요청할 수 없습니다.");
  const existing = await prisma.attendanceWaiver.findUnique({
    where: { staffId_workDate: { staffId, workDate } },
  });
  if (existing && !existing.withdrawnAt) return done("이미 요청해 둔 날입니다.");
  if (existing) {
    await prisma.attendanceWaiver.update({
      where: { id: existing.id },
      data: { withdrawnAt: null, requestedAt: at },
    });
    return done("휴게 미이용을 다시 요청했습니다.");
  }
  try {
    await prisma.attendanceWaiver.create({ data: { staffId, workDate, requestedAt: at } });
  } catch (error) {
    if (isUnique(error)) return done("이미 요청해 둔 날입니다.");
    throw error;
  }
  return done("휴게 미이용을 요청했습니다. 근로가 정확히 4시간일 때만 적용됩니다.");
}

export async function withdrawWaiver(staffId: string, workDate: string, at = new Date()): Promise<Result> {
  if (!isDay(workDate)) return fail(400, "날짜를 확인해 주세요.");
  if (workDate < WAIVER_START || seoulDate(at) !== workDate) {
    return fail(400, "근무 중에만 휴게 미이용을 철회할 수 있습니다.");
  }
  const day = await prisma.attendanceDay.findUnique({
    where: { staffId_workDate: { staffId, workDate } },
    select: { clockOutAt: true },
  });
  if (!day || day.clockOutAt) return fail(400, "근무 중에만 휴게 미이용을 철회할 수 있습니다.");
  const existing = await prisma.attendanceWaiver.findUnique({
    where: { staffId_workDate: { staffId, workDate } },
  });
  if (!existing || existing.withdrawnAt) return done("철회할 요청이 없습니다.");
  await prisma.attendanceWaiver.update({ where: { id: existing.id }, data: { withdrawnAt: at } });
  return done("휴게 미이용 요청을 철회했습니다.");
}

export async function requestCorrection(staffId: string, dayId: string, start: string, end: string): Promise<Result> {
  const day = await ownDay(staffId, dayId);
  if (!day) return fail(403, "본인 기록만 정정 요청할 수 있습니다.");
  const clocks = clocksOn(day.workDate, start, end);
  if (!clocks) return fail(400, "시각을 확인해 주세요.");
  const pending = await prisma.attendanceCorrection.findFirst({
    where: { dayId: day.id, status: "PENDING" },
    select: { id: true },
  });
  if (pending) return fail(409, "처리 대기 중인 정정 요청이 있습니다.");
  try {
    await prisma.attendanceCorrection.create({
      data: {
        dayId: day.id,
        kind: "REQUEST",
        status: "PENDING",
        beforeIn: day.clockInAt,
        beforeOut: day.clockOutAt,
        beforeBreak: day.breakOverride,
        afterIn: clocks.clockIn,
        afterOut: clocks.clockOut,
        requestedById: staffId,
      },
    });
  } catch (error) {
    if (isUnique(error)) return fail(409, "처리 대기 중인 정정 요청이 있습니다.");
    throw error;
  }
  return done("정정 요청을 남겼습니다. 대표가 처리합니다.");
}

export async function decideCorrection(actorId: string, role: StaffRole, correctionId: string, accept: boolean, at = new Date()): Promise<Result> {
  if (role !== "SUPER_ADMIN") return fail(403, "정정 요청은 대표만 처리합니다.");
  if (!isRecordId(correctionId)) return fail(400, "요청을 확인해 주세요.");
  const row = await prisma.attendanceCorrection.findUnique({ where: { id: correctionId } });
  if (!row || row.status !== "PENDING" || row.kind !== "REQUEST") return fail(409, "처리할 정정 요청이 없습니다.");
  if (accept) {
    await prisma.$transaction([
      prisma.attendanceDay.update({
        where: { id: row.dayId },
        data: { clockInAt: row.afterIn, clockOutAt: row.afterOut },
      }),
      prisma.attendanceCorrection.update({
        where: { id: row.id },
        data: { status: "APPLIED", processedById: actorId, processedAt: at },
      }),
    ]);
    return done("정정 요청을 반영했습니다.");
  }
  await prisma.attendanceCorrection.update({
    where: { id: row.id },
    data: { status: "REJECTED", processedById: actorId, processedAt: at },
  });
  return done("정정 요청을 반려했습니다. 원래 시각은 그대로입니다.");
}

export async function correctDay(
  actorId: string,
  role: StaffRole,
  dayId: string,
  start: string,
  end: string,
  breakMinutes: number | null,
  at = new Date(),
): Promise<Result> {
  if (role !== "SUPER_ADMIN") return fail(403, "출퇴근 시각은 대표만 고칩니다.");
  if (!isRecordId(dayId)) return fail(400, "기록을 확인해 주세요.");
  if (breakMinutes != null && (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 24 * 60)) {
    return fail(400, "휴게 분을 확인해 주세요.");
  }
  const day = await prisma.attendanceDay.findUnique({ where: { id: dayId } });
  if (!day) return fail(404, "기록을 찾을 수 없습니다.");
  const clocks = clocksOn(day.workDate, start, end);
  if (!clocks) return fail(400, "시각을 확인해 주세요.");
  const pending = await prisma.attendanceCorrection.findFirst({
    where: { dayId: day.id, status: "PENDING" },
    select: { id: true },
  });
  if (pending) return fail(409, "먼저 대기 중인 정정 요청을 처리해 주세요.");
  await prisma.$transaction([
    prisma.attendanceDay.update({
      where: { id: day.id },
      data: { clockInAt: clocks.clockIn, clockOutAt: clocks.clockOut, breakOverride: breakMinutes },
    }),
    prisma.attendanceCorrection.create({
      data: {
        dayId: day.id,
        kind: "DIRECT",
        status: "APPLIED",
        beforeIn: day.clockInAt,
        beforeOut: day.clockOutAt,
        beforeBreak: day.breakOverride,
        afterIn: clocks.clockIn,
        afterOut: clocks.clockOut,
        afterBreak: breakMinutes,
        setsBreak: true,
        requestedById: actorId,
        processedById: actorId,
        processedAt: at,
      },
    }),
  ]);
  return done("시각을 고치고 이력을 남겼습니다.");
}

export function cleanPhotoUrl(value: string) {
  const url = value.trim();
  if (!url) return { ok: true as const, url: "" };
  if (url.length > 400 || !/^https:\/\/[^\s]+$/.test(url)) {
    return { ok: false as const, message: "사진 주소는 https 로 입력해 주세요." };
  }
  return { ok: true as const, url };
}

export async function setOwnPhoto(staffId: string, photoUrl: string): Promise<Result> {
  const cleaned = cleanPhotoUrl(photoUrl);
  if (!cleaned.ok) return fail(400, cleaned.message);
  await prisma.staff.update({ where: { id: staffId }, data: { photoUrl: cleaned.url } });
  return done(cleaned.url ? "사진을 저장했습니다." : "사진을 지웠습니다.");
}

export async function readStaffDirectory(viewer: Viewer, now = new Date()) {
  const owner = viewer.role === "SUPER_ADMIN";
  const rows = await prisma.staff.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      active: true,
      department: true,
      title: true,
      hireDate: true,
      photoUrl: true,
      workSchedule: true,
      ...(owner ? { hourlyWage: true } : {}),
    },
  });
  const ids = rows.map((row) => row.id);
  const today = seoulDate(now);
  const records = ids.length === 0 ? [] : await prisma.attendanceDay.findMany({
    where: { staffId: { in: ids }, OR: [{ workDate: today }, { clockOutAt: null }] },
  });
  const dates = [...new Set(records.map((record) => record.workDate))];
  const waivers = dates.length === 0 ? [] : await prisma.attendanceWaiver.findMany({
    where: { staffId: { in: ids }, workDate: { in: dates }, withdrawnAt: null },
  });
  const waived = new Set(waivers.map((waiver) => `${waiver.staffId}:${waiver.workDate}`));
  const owners = rows.filter((row) => row.role === "SUPER_ADMIN" && row.active).length;
  const listed = rows.map((row) => {
    const open = records.find((record) => record.staffId === row.id && !record.clockOutAt);
    const todayRecord = records.find((record) => record.staffId === row.id && record.workDate === today);
    const current = open ?? todayRecord;
    const math = current ? workMath({
      schedule: row.workSchedule,
      clockIn: current.clockInAt,
      clockOut: current.clockOutAt,
      now,
      workDate: current.workDate,
      breakStart: current.breakStart,
      breakEnd: current.breakEnd,
      breakOverride: current.breakOverride,
      waiverActive: waived.has(`${row.id}:${current.workDate}`),
    }) : null;
    const hours = !row.active || !math ? "—" : math.open ? `현재 ${formatHours(math.workMinutes)}시간 · 미퇴근` : `${formatHours(math.workMinutes)}시간`;
    return {
      id: row.id,
      name: row.name,
      title: row.title,
      phone: row.phone,
      email: row.email,
      role: row.role,
      groupLabel: ACCESS_GROUP_LABEL[accessGroup(row.role)],
      active: row.active,
      department: row.department,
      hireDate: row.hireDate,
      photoUrl: row.photoUrl,
      schedule: row.workSchedule,
      hours,
      status: math?.open ? "로그인" as const : "로그오프" as const,
      lockRole: row.role === "SUPER_ADMIN" && row.active && owners < 2,
      hourlyWage: "hourlyWage" in row ? row.hourlyWage : undefined,
    };
  });
  return { owner, rows: listed };
}

export async function saveStaffProfile(actor: Viewer, input: {
  id: string;
  name: string;
  title: string;
  phone: string;
  email: string;
  hireDate: string;
  photoUrl: string;
  schedule: string;
  role: string;
  hourlyWage: number | null;
}): Promise<Result> {
  if (actor.role !== "SUPER_ADMIN") return fail(403, "인사 정보는 대표만 고칩니다.");
  if (!isRecordId(input.id)) return fail(400, "사원을 확인해 주세요.");
  const name = input.name.trim();
  const title = input.title.trim();
  const phone = input.phone.trim();
  if (!name || name.length > 40 || title.length > 40 || phone.length > 30) {
    return fail(400, "이름, 직급, 전화를 확인해 주세요.");
  }
  if (!ROLES.has(input.role as StaffRole)) return fail(400, "역할을 확인해 주세요.");
  if (!SCHEDULES[input.schedule as ScheduleKind]) return fail(400, "근무유형을 확인해 주세요.");
  const hireDate = input.hireDate.trim();
  if (hireDate && !isDay(hireDate)) return fail(400, "입사일을 확인해 주세요.");
  const photo = cleanPhotoUrl(input.photoUrl);
  if (!photo.ok) return fail(400, photo.message);
  if (input.hourlyWage != null && (!Number.isInteger(input.hourlyWage) || input.hourlyWage < 0 || input.hourlyWage > 10_000_000)) {
    return fail(400, "시급을 확인해 주세요.");
  }
  const current = await prisma.staff.findUnique({ where: { id: input.id }, select: { role: true, active: true, email: true } });
  if (!current) return fail(404, "사원을 찾을 수 없습니다.");
  const role = input.role as StaffRole;
  if (current.role === "SUPER_ADMIN" && current.active && role !== "SUPER_ADMIN") {
    const others = await prisma.staff.count({ where: { role: "SUPER_ADMIN", active: true, NOT: { id: input.id } } });
    if (others === 0) return fail(400, "활성 대표가 한 명이라 역할을 바꿀 수 없습니다.");
  }
  const data: Prisma.StaffUpdateInput = {
    name,
    title,
    phone,
    hireDate,
    photoUrl: photo.url,
    workSchedule: input.schedule as ScheduleKind,
    role,
    hourlyWage: input.hourlyWage,
  };
  const nextEmail = input.email.trim();
  if (nextEmail && nextEmail.toLowerCase() !== current.email.toLowerCase()) {
    const claimed = parseCompanyEmail(nextEmail);
    if (!claimed.ok) return fail(400, claimed.error);
    const taken = await prisma.staff.findFirst({
      where: { NOT: { id: input.id }, OR: [{ email: claimed.email }, { username: claimed.email }] },
      select: { id: true },
    });
    if (taken) return fail(400, "이미 쓰는 회사 메일입니다.");
    data.email = claimed.email;
    data.username = claimed.email;
  }
  await prisma.staff.update({ where: { id: input.id }, data });
  return done("인사 정보를 저장했습니다. 회사 메일을 바꿨으면 로그인 아이디도 같이 바뀝니다.");
}
