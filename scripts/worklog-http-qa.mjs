import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";

const base = process.env.QA_BASE;
const databaseUrl = process.env.DATABASE_URL;
if (!base || !databaseUrl) throw new Error("QA_BASE and DATABASE_URL are required");

const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
const password = "qa-pass-3";
const passwordHash = await bcrypt.hash(password, 4);

function cuid() {
  return `c${randomBytes(12).toString("hex")}`;
}

const people = [
  ["owner-qa", "정하늘", "SUPER_ADMIN"],
  ["manager-qa", "김도윤", "MANAGER"],
  ["employee-qa", "이하은", "EMPLOYEE"],
  ["employee2-qa", "박서준", "EMPLOYEE"],
];
const staff = {};
for (const [username, name, role] of people) {
  const id = cuid();
  await pool.query(
    `INSERT INTO "Staff" ("id", "username", "passwordHash", "name", "role", "active", "updatedAt") VALUES ($1, $2, $3, $4, $5::"StaffRole", true, NOW())`,
    [id, username, passwordHash, name, role],
  );
  staff[username] = { id, name };
}

const origin = new URL(base).origin;
const failures = [];

function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "ok" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function login(username) {
  const response = await fetch(`${base}/api/os/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username, password }),
  });
  const data = await response.json();
  const cookie = (response.headers.getSetCookie?.() ?? []).map((row) => row.split(";")[0]).join("; ");
  return { status: response.status, data, cookie };
}

async function api(cookie, method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      origin,
      cookie,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function page(cookie, path) {
  const response = await fetch(`${base}${path}`, { headers: { cookie } });
  return { status: response.status, text: await response.text() };
}

const owner = await login("owner-qa");
const manager = await login("manager-qa");
const employee = await login("employee-qa");
const employee2 = await login("employee2-qa");
check("login", owner.status === 200 && manager.status === 200 && employee.status === 200 && employee2.status === 200, String(owner.status));

const deniedTag = await api(employee.cookie, "POST", "/api/erp/journal/tags", { name: "홈페이지", color: "#1a4aac", active: true });
check("employee cannot create a project", deniedTag.status === 403, deniedTag.data?.message);

const home = await api(manager.cookie, "POST", "/api/erp/journal/tags", { name: "홈페이지", color: "#1a4aac", active: true });
const shoot = await api(manager.cookie, "POST", "/api/erp/journal/tags", { name: "촬영", color: "#0e7c66", active: true });
const retired = await api(owner.cookie, "POST", "/api/erp/journal/tags", { name: "종료", color: "#888888", active: true });
check("manager and owner create projects", home.status === 200 && shoot.status === 200 && retired.status === 200);

const tags = await pool.query(`SELECT "id", "name" FROM "WorkTag"`);
const tagId = Object.fromEntries(tags.rows.map((tag) => [tag.name, tag.id]));

const first = await api(employee.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-11",
  body: "메인 시안 2차를 고쳤다.",
  tagIds: [tagId["홈페이지"], tagId["촬영"], tagId["홈페이지"]],
});
const second = await api(employee.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-11",
  body: "푸터 문구를 확정했다.",
  tagIds: [tagId["홈페이지"]],
});
const past = await api(employee.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-08",
  body: "종료 프로젝트 과거 문장",
  tagIds: [tagId["종료"]],
});
const otherDay = await api(employee2.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-11",
  body: "동료만 있는 문장",
  tagIds: [tagId["촬영"]],
});
check("two bundles and a past bundle save", first.status === 200 && second.status === 200 && past.status === 200 && otherDay.status === 200, JSON.stringify([first.status, second.status, past.status, otherDay.status]));

const missing = await api(employee.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-11",
  body: "없는 태그",
  tagIds: ["missing-tag"],
});
check("unknown tag is rejected", missing.status === 400, missing.data?.message);

const off = await api(manager.cookie, "POST", "/api/erp/journal/tags", { id: tagId["종료"], name: "종료", color: "#888888", active: false });
check("manager deactivates a project", off.status === 200, off.data?.message);
const reuse = await api(employee.cookie, "POST", "/api/erp/journal", {
  workDate: "2026-12-12",
  body: "비활성은 새 입력 불가",
  tagIds: [tagId["종료"]],
});
check("inactive tag cannot be used again", reuse.status === 400, reuse.data?.message);

const ownTemplate = await api(employee.cookie, "POST", "/api/erp/journal/templates", {
  name: "시안 수정",
  body: "메인 시안을 수정한다.",
  tagIds: [tagId["홈페이지"]],
});
check("own template saves", ownTemplate.status === 200, ownTemplate.data?.message);

const ownPage = await page(employee.cookie, "/erp/journal?month=2026-12");
const otherJournal = await page(owner.cookie, `/erp/journal?month=2026-12&staff=${staff["employee-qa"].id}&day=2026-12-11`);
const employee2Page = await page(employee2.cookie, "/erp/journal?month=2026-12");
const managerJournal = await page(manager.cookie, `/erp/journal?month=2026-12&staff=${staff["employee-qa"].id}`);
const pastAt = ownPage.text.indexOf("종료 프로젝트 과거 문장");
const pastChunk = pastAt >= 0 ? ownPage.text.slice(pastAt, pastAt + 500) : "";
check(
  "own page has both bundles and the past inactive tag",
  ownPage.status === 200
    && ownPage.text.includes("메인 시안 2차를 고쳤다.")
    && ownPage.text.includes("푸터 문구를 확정했다.")
    && pastChunk.includes("종료")
    && pastChunk.includes("false"),
);
check("own template is on the owner account only", ownPage.text.includes("시안 수정") && !employee2Page.text.includes("시안 수정"));
check("owner reads another journal without the write controls", otherJournal.status === 200 && otherJournal.text.includes("조회만") && otherJournal.text.includes("메인 시안 2차를 고쳤다.") && !otherJournal.text.includes("프로젝트 양식 추가"));
check("manager cannot open a colleague journal", managerJournal.status === 200 && managerJournal.text.includes("다른 직원의 업무일지는 볼 수 없습니다.") && !managerJournal.text.includes("메인 시안 2차를 고쳤다."));

const ownerWrite = await api(owner.cookie, "POST", "/api/erp/journal", {
  staffId: staff["employee-qa"].id,
  workDate: "2026-12-11",
  body: "대표가 고친 문장",
  tagIds: [tagId["홈페이지"]],
});
check("owner cannot edit another journal", ownerWrite.status === 403, ownerWrite.data?.message);
const employeeLog = await pool.query(`SELECT "id" FROM "WorkLog" WHERE "staffId" = $1 AND "body" = $2`, [staff["employee-qa"].id, "메인 시안 2차를 고쳤다."]);
const ownerDelete = await api(owner.cookie, "DELETE", `/api/erp/journal/${employeeLog.rows[0].id}`);
check("owner cannot delete another journal", ownerDelete.status === 403, ownerDelete.data?.message);

const ownerDash = await page(owner.cookie, "/erp/dashboard?month=2026-12");
const ownerFiltered = await page(owner.cookie, `/erp/dashboard?month=2026-12&staff=${staff["employee2-qa"].id}`);
const employeeDash = await page(employee.cookie, "/erp/dashboard?month=2026-12");
const managerDash = await page(manager.cookie, `/erp/dashboard?month=2026-12&staff=${staff["employee-qa"].id}`);
check("owner dashboard includes both people", ownerDash.text.includes("메인 시안 2차를 고쳤다.") && ownerDash.text.includes("동료만 있는 문장"));
check("owner filter keeps one person", ownerFiltered.text.includes("동료만 있는 문장") && !ownerFiltered.text.includes("메인 시안 2차를 고쳤다."));
check("employee dashboard hides the colleague", employeeDash.text.includes("메인 시안 2차를 고쳤다.") && !employeeDash.text.includes("동료만 있는 문장"));
check("manager dashboard rejects another staff", managerDash.text.includes("다른 직원의 건수는 볼 수 없습니다.") && !managerDash.text.includes("메인 시안 2차를 고쳤다."));

const homeLinks = (ownerDash.text.match(/홈페이지/g) ?? []).length;
check("dashboard payload still has the project name", homeLinks > 0, String(homeLinks));

const work = await page(employee.cookie, "/erp/work");
check("estimate work schedule still opens", work.status === 200 && work.text.includes("업무일정표"));

await pool.end();
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("http qa ok");
