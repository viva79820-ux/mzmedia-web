import { NextResponse } from "next/server";
import { readStaffDirectory, saveStaffProfile, type Result } from "@/lib/erp-attendance";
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

export async function GET() {
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const data = await readStaffDirectory(staff);
  return NextResponse.json({
    ok: true,
    owner: data.owner,
    staff: data.rows.map((row) => ({
      id: row.id,
      name: row.name,
      title: row.title,
      phone: row.phone,
      email: row.email,
      role: row.role,
      group: row.groupLabel,
      active: row.active,
      hours: row.hours,
      status: row.status,
      schedule: row.schedule,
      ...(data.owner ? { hourlyWage: row.hourlyWage ?? null } : {}),
    })),
  });
}

export async function PATCH(request: Request) {
  if (rejectedOrigin(request)) return message("화면에서 다시 저장해 주세요.", 403);
  const staff = await getSessionStaff();
  if (!staff) return message("직원 로그인이 필요합니다.", 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return message("내용을 확인해 주세요.", 400);
  const wage = body.hourlyWage;
  const hourlyWage = wage === null || wage === "" ? null : typeof wage === "number" ? wage : Number.NaN;
  if (hourlyWage != null && !Number.isInteger(hourlyWage)) return message("시급을 확인해 주세요.", 400);
  const text = (key: string) => (typeof body[key] === "string" ? body[key] : "");
  return fromResult(await saveStaffProfile(staff, {
    id: text("id"),
    name: text("name"),
    title: text("title"),
    phone: text("phone"),
    email: text("email"),
    hireDate: text("hireDate"),
    photoUrl: text("photoUrl"),
    schedule: text("schedule"),
    role: text("role"),
    hourlyWage,
  }));
}
