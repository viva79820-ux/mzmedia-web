import { NextResponse } from "next/server";
import {
  clockIn,
  clockOut,
  correctDay,
  decideCorrection,
  erpAttendanceInput,
  readCalendar,
  recordBreak,
  requestCorrection,
  requestWaiver,
  setOwnPhoto,
  withdrawWaiver,
  type Result,
} from "@/lib/erp-attendance";
import { getSessionStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

function message(text: string, status = 200) {
  return NextResponse.json({ ok: status < 400, message: text }, { status });
}

function fromResult(result: Result) {
  return message(result.message, result.ok ? 200 : result.status);
}

function rejectedOrigin(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return request.headers.get("origin") !== origin
    || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "");
}

function text(body: Record<string, unknown>, key: string) {
  return typeof body[key] === "string" ? body[key] : "";
}

const ATTENDANCE_WRITES = new Set(["in", "out", "break", "waiver", "withdraw", "request", "decide", "correct"]);

export async function GET(request: Request) {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const month = new URL(request.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return message("월을 확인해 주세요.", 400);
  const data = await readCalendar(staff, month);
  const monthHasAttendance = data.entries.some((entry) => entry.workDate.startsWith(month));
  const linked = erpAttendanceInput() || monthHasAttendance;
  return NextResponse.json({
    ok: true,
    month: data.month,
    team: data.team,
    completedMinutes: linked ? data.completedMinutes : null,
    names: data.people.map((person) => person.name),
    lines: data.entries.filter((entry) => entry.workDate.startsWith(month)).map((entry) => entry.line),
    leaveDates: data.leaves.filter((mark) => mark.workDate.startsWith(month)).map((mark) => mark.workDate),
  });
}

export async function POST(request: Request) {
  if (rejectedOrigin(request)) return message("화면에서 다시 저장해 주세요.", 403);
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return message("내용을 확인해 주세요.", 400);
  const action = text(body, "action");
  if (ATTENDANCE_WRITES.has(action) && !erpAttendanceInput()) {
    return message("출퇴근 기록은 가치업에서 확인해 주세요.", 403);
  }

  if (action === "in") return fromResult(await clockIn(staff.id));
  if (action === "out") return fromResult(await clockOut(staff.id));
  if (action === "photo") return fromResult(await setOwnPhoto(staff.id, text(body, "photoUrl")));
  if (action === "break") return fromResult(await recordBreak(staff.id, text(body, "dayId"), text(body, "start"), text(body, "end")));
  if (action === "waiver") return fromResult(await requestWaiver(staff.id, text(body, "workDate")));
  if (action === "withdraw") return fromResult(await withdrawWaiver(staff.id, text(body, "workDate")));
  if (action === "request") return fromResult(await requestCorrection(staff.id, text(body, "dayId"), text(body, "start"), text(body, "end")));
  if (action === "decide") {
    if (typeof body.accept !== "boolean") return message("처리 내용을 확인해 주세요.", 400);
    return fromResult(await decideCorrection(staff.id, staff.role, text(body, "correctionId"), body.accept));
  }
  if (action === "correct") {
    const raw = body.breakMinutes;
    const breakMinutes = raw === null || raw === "" ? null : typeof raw === "number" ? raw : Number.NaN;
    if (breakMinutes != null && !Number.isInteger(breakMinutes)) return message("휴게 분을 확인해 주세요.", 400);
    return fromResult(await correctDay(staff.id, staff.role, text(body, "dayId"), text(body, "start"), text(body, "end"), breakMinutes));
  }
  return message("요청을 확인해 주세요.", 400);
}
