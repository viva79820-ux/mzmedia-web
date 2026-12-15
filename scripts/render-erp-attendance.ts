import { SignJWT } from "jose";
import { prisma, getPool } from "@/lib/db";
import type { StaffRole } from "@/generated/prisma/client";

const url = process.env.DATABASE_URL ?? "";
const secret = process.env.AUTH_SECRET ?? "";
const base = process.env.ERP_BASE ?? "http://127.0.0.1:3312";
if (!url.includes("127.0.0.1") || !url.includes("/mz_qa")) throw new Error("refusing a non-isolated database");
if (secret.length < 16) throw new Error("AUTH_SECRET is missing");

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function token(staff: { id: string; username: string; name: string; role: StaffRole }) {
  return new SignJWT({ username: staff.username, name: staff.name, role: staff.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(staff.id)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
}

async function person(name: string, role: StaffRole, wage: number | null) {
  const email = `render02-${name}@mzmedia.co.kr`;
  return prisma.staff.create({
    data: {
      username: email,
      passwordHash: "x",
      name,
      email,
      role,
      workSchedule: "FULL",
      title: "검수",
      hourlyWage: wage,
      active: true,
    },
    select: { id: true, username: true, name: true, role: true },
  });
}

async function main() {
  const owner = await person("화면대표", "SUPER_ADMIN", null);
  const manager = await person("화면관리", "MANAGER", null);
  const employee = await person("화면사원", "EMPLOYEE", 11111);
  const ids = [owner.id, manager.id, employee.id];
  const cookies = {
    owner: `mz_staff=${await token(owner)}`,
    manager: `mz_staff=${await token(manager)}`,
    employee: `mz_staff=${await token(employee)}`,
  };
  try {
    const landing = await fetch(`${base}/erp`, { headers: { cookie: cookies.employee }, redirect: "manual" });
    check(landing.status >= 300 && landing.status < 400, "employee /erp should redirect");
    check(landing.headers.get("location")?.endsWith("/erp/calendar") === true, "employee landing should be the calendar");

    const employeeCalendar = await fetch(`${base}/erp/calendar`, { headers: { cookie: cookies.employee } });
    const employeeHtml = await employeeCalendar.text();
    check(employeeCalendar.status === 200 && employeeHtml.includes("근태 달력") && employeeHtml.includes("출근"), "employee calendar should render");

    const employeeStaff = await fetch(`${base}/erp/staff`, { headers: { cookie: cookies.employee } });
    check(employeeStaff.status === 404, "employee staff address should be closed");
    const employeeStaffApi = await fetch(`${base}/api/erp/staff`, { headers: { cookie: cookies.employee } });
    check(employeeStaffApi.status === 403, "employee staff API should be closed");
    const managerStaffApi = await fetch(`${base}/api/erp/staff`, { headers: { cookie: cookies.manager } });
    check(managerStaffApi.status === 403, "manager staff API should be closed");

    const ownerStaff = await fetch(`${base}/erp/staff?id=${employee.id}`, { headers: { cookie: cookies.owner } });
    const ownerStaffHtml = await ownerStaff.text();
    const wageShown = ownerStaffHtml.includes("시급") && (ownerStaffHtml.includes("11,111") || ownerStaffHtml.includes("11111"));
    if (!wageShown) {
      const text = ownerStaffHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 500);
      console.error(`OWNER_STAFF ${ownerStaff.status} ${text}`);
    }
    check(ownerStaff.status === 200 && wageShown, "owner staff card should show the wage");
    check(!employeeHtml.includes("11,111"), "employee calendar should not show a wage");

    const clock = await fetch(`${base}/api/erp/calendar`, {
      method: "POST",
      headers: { cookie: cookies.employee, origin: base, "content-type": "application/json" },
      body: JSON.stringify({ action: "in" }),
    });
    check(clock.status === 200, "employee clock-in");
    const again = await fetch(`${base}/api/erp/calendar`, {
      method: "POST",
      headers: { cookie: cookies.employee, origin: base, "content-type": "application/json" },
      body: JSON.stringify({ action: "in" }),
    });
    check(again.status === 409, "duplicate clock-in through the API");
    const forged = await fetch(`${base}/api/erp/calendar`, {
      method: "POST",
      headers: { cookie: cookies.manager, origin: "https://example.invalid", "content-type": "application/json" },
      body: JSON.stringify({ action: "in" }),
    });
    check(forged.status === 403, "cross-origin clock-in should be rejected");

    const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).format(new Date());
    const ownApi = await fetch(`${base}/api/erp/calendar?month=${month}`, { headers: { cookie: cookies.employee } });
    const ownJson = await ownApi.json() as { names?: string[]; lines?: string[] };
    check(ownApi.status === 200 && ownJson.names?.join() === "화면사원" && ownJson.lines?.some((line) => line.includes("미퇴근")), "employee API is own attendance");
    const teamApi = await fetch(`${base}/api/erp/calendar?month=${month}`, { headers: { cookie: cookies.manager } });
    const teamJson = await teamApi.json() as { names?: string[] };
    check(teamApi.status === 200 && teamJson.names?.includes("화면사원") && teamJson.names?.includes("화면관리"), "manager API sees the team");

    const employeeAfter = await (await fetch(`${base}/erp/calendar`, { headers: { cookie: cookies.employee } })).text();
    const managerAfter = await (await fetch(`${base}/erp/calendar`, { headers: { cookie: cookies.manager } })).text();
    check(employeeAfter.includes("화면사원") && !employeeAfter.includes("화면관리"), "employee screen hides other people");
    check(managerAfter.includes("화면사원") && managerAfter.includes("화면관리"), "manager screen shows the team");
    console.log("RENDER_OK");
  } finally {
    await prisma.attendanceCorrection.deleteMany({ where: { OR: [{ requestedById: { in: ids } }, { processedById: { in: ids } }] } });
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
