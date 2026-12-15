import { prisma, getPool } from "@/lib/db";
import { apiAllowed, loginDestination, pageAllowed } from "@/lib/erp-access";
import {
  clockIn,
  clockOut,
  correctDay,
  decideCorrection,
  readCalendar,
  readStaffDirectory,
  recordBreak,
  requestCorrection,
  requestWaiver,
  saveStaffProfile,
  withdrawWaiver,
} from "@/lib/erp-attendance";
import { assertAttendanceRules, atSeoul } from "@/lib/erp-attendance-calc";
import type { StaffRole } from "@/generated/prisma/client";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("127.0.0.1") || !url.includes("/mz_qa")) {
  throw new Error("refusing to run outside the isolated mz_qa database");
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function person(name: string, role: StaffRole, schedule: "FULL" | "AM" | "PM") {
  const email = `att02-${name}@mzmedia.co.kr`;
  return prisma.staff.create({
    data: {
      username: email,
      passwordHash: "x",
      name,
      email,
      role,
      workSchedule: schedule,
      title: schedule,
      active: true,
    },
    select: { id: true, name: true, role: true },
  });
}

async function day(viewer: { id: string; role: StaffRole }, staffId: string, workDate: string) {
  const data = await readCalendar(viewer, workDate.slice(0, 7));
  return data.entries.find((entry) => entry.staffId === staffId && entry.workDate === workDate) ?? null;
}

async function main() {
  assertAttendanceRules();
  const owner = await person("대표검수", "SUPER_ADMIN", "FULL");
  const manager = await person("관리자검수", "MANAGER", "FULL");
  const employee = await person("오전검수", "EMPLOYEE", "AM");
  const afternoon = await person("오후검수", "EMPLOYEE", "PM");
  const full = await person("풀타임검수", "EMPLOYEE", "FULL");
  const ids = [owner.id, manager.id, employee.id, afternoon.id, full.id];

  try {
    check(await pageAllowed("EMPLOYEE", "/erp/staff") === false, "employee staff page should stay closed");
    check(await pageAllowed("SUPER_ADMIN", "/erp/staff") === true, "owner staff page should open");
    check(await pageAllowed("EMPLOYEE", "/erp/calendar") === true, "employee calendar should open");
    check(await apiAllowed("MANAGER", "/api/erp/staff") === false, "manager staff API should stay closed");
    check(await apiAllowed("SUPER_ADMIN", "/api/erp/staff") === true, "owner staff API should open");
    check(await apiAllowed("EMPLOYEE", "/api/erp/calendar") === true, "employee calendar API should open");
    check(await loginDestination("EMPLOYEE", null) === "/erp/calendar", "employee should land on the calendar");
    check(await loginDestination("ACCOUNTING", null) === "/erp/calendar", "accounting should land on the calendar");
    check(await loginDestination("MANAGER", null) === "/erp/calendar", "manager should land on the calendar");

    await prisma.erpPageAccess.create({ data: { pageKey: "erp-calendar", group: "STAFF", visible: false } });
    check(await pageAllowed("EMPLOYEE", "/erp/calendar") === false, "hidden calendar address should stay closed");
    check(await apiAllowed("EMPLOYEE", "/api/erp/calendar") === false, "hidden calendar API should stay closed");
    check(await loginDestination("EMPLOYEE", null) !== "/erp/calendar", "hidden calendar should not be the landing page");
    await prisma.erpPageAccess.delete({ where: { pageKey_group: { pageKey: "erp-calendar", group: "STAFF" } } });

    const locked = await saveStaffProfile(owner, {
      id: owner.id, name: owner.name, title: "대표", phone: "", email: "att02-대표검수@mzmedia.co.kr",
      hireDate: "2024-01-02", photoUrl: "", schedule: "FULL", role: "MANAGER", hourlyWage: null,
    });
    check(!locked.ok, "the only owner role should stay");

    const denied = await saveStaffProfile(manager, {
      id: full.id, name: "풀타임검수", title: "직원", phone: "010-0000-0000", email: "att02-풀타임검수@mzmedia.co.kr",
      hireDate: "", photoUrl: "", schedule: "AM", role: "EMPLOYEE", hourlyWage: 1,
    });
    check(!denied.ok && denied.status === 403, "manager should not edit HR");

    const saved = await saveStaffProfile(owner, {
      id: full.id, name: "풀타임검수", title: "직원", phone: "010-0000-0000", email: "att02-풀타임검수@mzmedia.co.kr",
      hireDate: "2025-03-01", photoUrl: "", schedule: "FULL", role: "EMPLOYEE", hourlyWage: 10320,
    });
    check(saved.ok, "owner should save HR");
    const ownerList = await readStaffDirectory(owner);
    const managerList = await readStaffDirectory(manager);
    check(ownerList.rows.find((row) => row.id === full.id)?.hourlyWage === 10320, "owner should see the wage");
    check(managerList.rows.find((row) => row.id === full.id)?.hourlyWage == null, "manager should not see the wage");

    const overnightIn = await clockIn(full.id, atSeoul("2026-12-10", "22:00"));
    check(overnightIn.ok, "overnight clock-in");
    const blockedNext = await clockIn(full.id, atSeoul("2026-12-11", "09:00"));
    check(!blockedNext.ok, "clock-in while open should not create a row");
    const beforeOut = await prisma.attendanceDay.count({ where: { staffId: full.id } });
    const overnightOut = await clockOut(full.id, atSeoul("2026-12-10", "00:30", true));
    check(overnightOut.ok, "next-day clock-out");
    const afterOut = await prisma.attendanceDay.count({ where: { staffId: full.id } });
    const overnight = await day(owner, full.id, "2026-12-10");
    check(beforeOut === 1 && afterOut === 1 && overnight && !overnight.open, "next-day clock-out should attach to the open row");
    check(await day(owner, full.id, "2026-12-11") === null, "next-day clock-out should not open a new day");

    const first = await clockIn(full.id, atSeoul("2026-12-11", "09:00"));
    const second = await clockIn(full.id, atSeoul("2026-12-11", "09:05"));
    check(first.ok && !second.ok, "a second clock-in should be rejected");
    check(await prisma.attendanceDay.count({ where: { staffId: full.id, workDate: "2026-12-11" } }) === 1, "duplicate clock-in");
    const closed = await clockOut(full.id, atSeoul("2026-12-11", "18:00"));
    const closedAgain = await clockOut(full.id, atSeoul("2026-12-11", "18:10"));
    check(closed.ok && !closedAgain.ok, "a second clock-out should be rejected");
    const fullDay = await day(owner, full.id, "2026-12-11");
    check(fullDay?.workMinutes === 480 && fullDay.breakMinutes === 60 && !fullDay.needsReview, "full day should be 8 hours");

    const corrected = await correctDay(owner.id, owner.role, fullDay.id, "09:10", "18:00", 60);
    check(corrected.ok, "owner correction");
    const managerCorrect = await correctDay(manager.id, manager.role, fullDay.id, "09:00", "18:00", 60);
    check(!managerCorrect.ok && managerCorrect.status === 403, "manager correction should be rejected");
    const requested = await requestCorrection(full.id, fullDay.id, "09:05", "18:00");
    const requestedAgain = await requestCorrection(full.id, fullDay.id, "09:06", "18:00");
    const managerRequest = await requestCorrection(manager.id, fullDay.id, "09:00", "18:00");
    check(requested.ok && !requestedAgain.ok && !managerRequest.ok, "one own correction request");
    const pending = await day(owner, full.id, "2026-12-11");
    const pendingRow = pending?.corrections.find((item) => item.pending);
    check(pendingRow, "pending correction");
    const managerDecision = await decideCorrection(manager.id, manager.role, pendingRow.id, true);
    check(!managerDecision.ok, "manager should not decide");
    const approved = await decideCorrection(owner.id, owner.role, pendingRow.id, true);
    check(approved.ok, "owner should approve");
    const finalDay = await day(owner, full.id, "2026-12-11");
    check(finalDay?.clockIn === "09:05", "approved time should show");
    check(finalDay?.corrections.some((item) => item.summary.includes("09:00") && item.summary.includes(owner.name)), "original value and actor should remain");

    check((await clockIn(employee.id, atSeoul("2026-12-09", "09:00"))).ok, "before-law in");
    check(!(await requestWaiver(employee.id, "2026-12-09", atSeoul("2026-12-09", "10:00"))).ok, "waiver before 2026-12-10 is refused");
    check((await clockOut(employee.id, atSeoul("2026-12-09", "13:00"))).ok, "before-law out");
    await prisma.attendanceWaiver.create({
      data: { staffId: employee.id, workDate: "2026-12-09", requestedAt: atSeoul("2026-12-09", "10:00") },
    });
    const beforeLaw = await day(employee, employee.id, "2026-12-09");
    check(beforeLaw && !beforeLaw.waiverApplied && beforeLaw.workMinutes === 240 && beforeLaw.needsReview, "a stored waiver before the effective date stays off");

    check((await clockIn(employee.id, atSeoul("2026-12-10", "09:00"))).ok, "morning in");
    check(!(await requestWaiver(employee.id, "2026-12-10", atSeoul("2026-12-11", "10:00"))).ok, "waiver time must be the same work day");
    check((await requestWaiver(employee.id, "2026-12-10", atSeoul("2026-12-10", "10:00"))).ok, "morning waiver");
    check((await clockOut(employee.id, atSeoul("2026-12-10", "13:00"))).ok, "morning out");
    const amWaived = await day(employee, employee.id, "2026-12-10");
    check(amWaived?.waiverApplied && amWaived.workMinutes === 240 && !amWaived.needsReview, "morning 4h waiver");
    check(!(await requestWaiver(employee.id, "2026-12-10", atSeoul("2026-12-10", "13:10"))).ok, "new waiver after clock-out is refused");
    const amStill = await day(employee, employee.id, "2026-12-10");
    check(amStill?.waiverApplied && amStill.clockOut === "13:00", "a refused late waiver leaves the closed day");

    check((await clockIn(employee.id, atSeoul("2026-12-11", "09:00"))).ok, "withdraw in");
    check((await requestWaiver(employee.id, "2026-12-11", atSeoul("2026-12-11", "10:00"))).ok, "withdraw-day waiver");
    check((await withdrawWaiver(employee.id, "2026-12-11", atSeoul("2026-12-11", "11:00"))).ok, "withdraw");
    check((await requestWaiver(employee.id, "2026-12-11", atSeoul("2026-12-11", "11:30"))).ok, "waiver again while working");
    check((await withdrawWaiver(employee.id, "2026-12-11", atSeoul("2026-12-11", "12:00"))).ok, "withdraw again");
    check((await clockOut(employee.id, atSeoul("2026-12-11", "13:00"))).ok, "withdraw out");
    const amWithdrawn = await day(employee, employee.id, "2026-12-11");
    check(amWithdrawn && !amWithdrawn.waiverApplied && amWithdrawn.workMinutes === 240 && amWithdrawn.needsReview, "withdrawn waiver does not deduct");
    check(!(await requestWaiver(employee.id, "2026-12-11", atSeoul("2026-12-11", "13:10"))).ok, "re-request after clock-out is refused");

    check((await clockIn(employee.id, atSeoul("2026-12-14", "09:00"))).ok, "bare in");
    check((await clockOut(employee.id, atSeoul("2026-12-14", "13:00"))).ok, "bare out");
    const amBare = await day(employee, employee.id, "2026-12-14");
    check(amBare?.workMinutes === 240 && !amBare.waiverApplied && amBare.needsReview, "4h without a request stays flagged");

    check((await clockIn(employee.id, atSeoul("2026-12-15", "09:00"))).ok, "over in");
    check((await requestWaiver(employee.id, "2026-12-15", atSeoul("2026-12-15", "10:00"))).ok, "overtime waiver");
    check((await clockOut(employee.id, atSeoul("2026-12-15", "13:30"))).ok, "over out");
    const over = await day(employee, employee.id, "2026-12-15");
    check(over && !over.waiverApplied && over.workMinutes === 270 && over.needsReview, "over 4h ignores the waiver");
    const breakWrite = await recordBreak(employee.id, over.id, "12:00", "12:20");
    const managerBreak = await recordBreak(manager.id, over.id, "12:00", "12:30");
    check(breakWrite.ok && !managerBreak.ok, "only the person records a break");
    const recorded = await day(employee, employee.id, "2026-12-15");
    check(recorded?.breakMinutes === 20 && recorded.workMinutes === 250 && recorded.clockOut === "13:30", "recorded break does not erase clocks or top up rest");

    const overBySeconds = new Date(atSeoul("2026-12-16", "13:00").getTime() + 30_000);
    check((await clockIn(employee.id, atSeoul("2026-12-16", "09:00"))).ok, "seconds in");
    check((await requestWaiver(employee.id, "2026-12-16", atSeoul("2026-12-16", "10:00"))).ok, "seconds waiver");
    check((await clockOut(employee.id, overBySeconds)).ok, "seconds out");
    const secondsRow = await prisma.attendanceDay.findUnique({
      where: { staffId_workDate: { staffId: employee.id, workDate: "2026-12-16" } },
    });
    const secondsDay = await day(employee, employee.id, "2026-12-16");
    check(secondsRow?.clockOutAt?.getTime() === overBySeconds.getTime() && secondsRow.breakStart === "" && secondsRow.breakEnd === "", "raw clocks and breaks stay");
    check(secondsDay && !secondsDay.waiverApplied && secondsDay.clockOut === "13:00" && secondsDay.needsReview, "seconds past 4h do not use the waiver");

    check((await clockIn(afternoon.id, atSeoul("2026-12-10", "14:00"))).ok, "afternoon in");
    check((await requestWaiver(afternoon.id, "2026-12-10", atSeoul("2026-12-10", "15:00"))).ok, "afternoon waiver");
    check((await clockOut(afternoon.id, atSeoul("2026-12-10", "18:00"))).ok, "afternoon out");
    const pm = await day(afternoon, afternoon.id, "2026-12-10");
    check(pm?.waiverApplied && pm.workMinutes === 240 && !pm.needsReview, "afternoon 4h waiver");
    check(!(await requestWaiver(full.id, "2026-12-11", atSeoul("2026-12-11", "10:00"))).ok, "full-time cannot file a waiver");

    const own = await readCalendar(employee, "2026-12");
    const team = await readCalendar(manager, "2026-12");
    check(own.people.every((item) => item.id === employee.id), "employee calendar is own rows only");
    check(team.people.some((item) => item.id === employee.id) && team.people.some((item) => item.id === full.id), "manager sees the team");

    const completed = (await readCalendar(owner, "2026-12")).completedMinutes;
    check((await clockIn(full.id, atSeoul("2026-12-12", "09:00"))).ok, "open clock-in");
    const openMonth = await readCalendar(owner, "2026-12");
    const open = openMonth.entries.find((entry) => entry.staffId === full.id && entry.workDate === "2026-12-12");
    check(open?.open && open.line.includes("미퇴근") && openMonth.completedMinutes === completed, "an open day is visible and excluded from the total");

    console.log("ATTENDANCE_OK");
  } finally {
    await prisma.erpPageAccess.deleteMany({ where: { pageKey: "erp-calendar", group: "STAFF" } });
    await prisma.attendanceCorrection.deleteMany({
      where: { OR: [{ requestedById: { in: ids } }, { processedById: { in: ids } }] },
    });
    await prisma.attendanceDay.deleteMany({ where: { staffId: { in: ids } } });
    await prisma.attendanceWaiver.deleteMany({ where: { staffId: { in: ids } } });
    await prisma.staff.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
    await getPool().end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
