import { applyEntries, readEntry, emptyEntry } from "@/lib/wage-entry";
import { NextResponse } from "next/server";
import { requirePayrollOwner } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { asHoursMap, DEFAULT_HOURLY_WAGE } from "@/lib/wages";

export const runtime = "nodejs";

function unauthorized() {
  return NextResponse.json({ ok: false }, { status: 401 });
}

function parseYearMonth(yearRaw: unknown, monthRaw: unknown) {
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

export async function GET(request: Request) {
  try {
    await requirePayrollOwner();
    const url = new URL(request.url);
    const workerId = String(url.searchParams.get("workerId") || "").trim();
    const parsed = parseYearMonth(
      url.searchParams.get("year"),
      url.searchParams.get("month"),
    );
    if (!workerId || !parsed) {
      return NextResponse.json(
        { ok: false, message: "직원과 연월이 필요합니다." },
        { status: 400 },
      );
    }

    const worker = await prisma.worker.findUnique({ where: { id: workerId } });
    if (!worker) {
      return NextResponse.json(
        { ok: false, message: "직원을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    const sheet = await prisma.wageMonth.findUnique({
      where: {
        workerId_year_month: {
          workerId,
          year: parsed.year,
          month: parsed.month,
        },
      },
    });

    const saved = readEntry(
      (sheet?.hoursByDate as Record<string, unknown> | null)?.__valueUp,
      parsed.year,
      parsed.month,
    );
    const valueUp = saved ?? emptyEntry();
    if (!saved) {
      const pref = await prisma.osSetting.findUnique({
        where: { key: "payroll:entry:" + workerId },
      });
      if (pref) {
        const v = JSON.parse(pref.value);
        valueUp.full = v.full === true;
        valueUp.clockDot = v.clockDot !== false;
      }
    }
    return NextResponse.json({
      worker: {
        id: worker.id,
        name: worker.name,
        hourlyWage: worker.hourlyWage,
        holidayPayEnabled: worker.holidayPayEnabled,
      },
      sheet: {
        workerId,
        year: parsed.year,
        month: parsed.month,
        hourlyWage: sheet?.hourlyWage ?? worker.hourlyWage,
        holidayPayEnabled: sheet?.holidayPayEnabled ?? worker.holidayPayEnabled,
        hoursByDate: asHoursMap(sheet?.hoursByDate),
        valueUp,
        memo: sheet?.memo ?? "",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return unauthorized();
    }
    console.error(error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    await requirePayrollOwner();
    const body = (await request.json().catch(() => ({}))) as {
      workerId?: string;
      year?: number;
      month?: number;
      hourlyWage?: number;
      holidayPayEnabled?: boolean;
      hoursByDate?: unknown;
      valueUp?: unknown;
      memo?: string;
      name?: string;
    };

    const workerId = String(body.workerId || "").trim();
    const parsed = parseYearMonth(body.year, body.month);
    if (!workerId || !parsed) {
      return NextResponse.json(
        { ok: false, message: "직원과 연월이 필요합니다." },
        { status: 400 },
      );
    }

    const worker = await prisma.worker.findUnique({ where: { id: workerId } });
    if (!worker) {
      return NextResponse.json(
        { ok: false, message: "직원을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    const hourlyWage =
      Number.isFinite(Number(body.hourlyWage)) && Number(body.hourlyWage) >= 0
        ? Math.round(Number(body.hourlyWage))
        : worker.hourlyWage || DEFAULT_HOURLY_WAGE;
    const holidayPayEnabled =
      typeof body.holidayPayEnabled === "boolean"
        ? body.holidayPayEnabled
        : worker.holidayPayEnabled;
    const v = readEntry(body.valueUp, parsed.year, parsed.month);
    if (!v)
      return NextResponse.json(
        { ok: false, message: "새로고침 후 시간을 확인해 주세요." },
        { status: 400 },
      );
    const hoursByDate = {
      ...applyEntries(asHoursMap(body.hoursByDate), v),
      __valueUp: v,
    };
    const pref = {
      key: "payroll:entry:" + workerId,
      value: JSON.stringify({ full: v.full, clockDot: v.clockDot }),
    };
    const memo = typeof body.memo === "string" ? body.memo : "";
    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : worker.name;

    const [sheet] = await prisma.$transaction([
      prisma.wageMonth.upsert({
        where: {
          workerId_year_month: {
            workerId,
            year: parsed.year,
            month: parsed.month,
          },
        },
        create: {
          workerId,
          year: parsed.year,
          month: parsed.month,
          hourlyWage,
          holidayPayEnabled,
          hoursByDate,
          memo,
        },
        update: {
          hourlyWage,
          holidayPayEnabled,
          hoursByDate,
          memo,
        },
      }),
      prisma.osSetting.upsert({
        where: { key: pref.key },
        create: pref,
        update: { value: pref.value },
      }),
      prisma.worker.update({
        where: { id: workerId },
        data: { name, hourlyWage, holidayPayEnabled },
      }),
    ]);

    return NextResponse.json({
      worker: {
        id: workerId,
        name,
        hourlyWage,
        holidayPayEnabled,
      },
      sheet: {
        workerId,
        year: parsed.year,
        month: parsed.month,
        hourlyWage: sheet.hourlyWage,
        holidayPayEnabled: sheet.holidayPayEnabled,
        hoursByDate: asHoursMap(sheet.hoursByDate),
        valueUp: v,
        memo: sheet.memo,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return unauthorized();
    }
    console.error(error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
