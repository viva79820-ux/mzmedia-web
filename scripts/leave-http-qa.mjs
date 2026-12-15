import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import { accruedLeave, weekdayDates } from "../src/lib/approval.ts";

const base = process.env.QA_BASE;
const databaseUrl = process.env.DATABASE_URL;
if (!base || !databaseUrl) throw new Error("QA_BASE and DATABASE_URL are required");
if (new URL(base).hostname !== "127.0.0.1" || new URL(databaseUrl).hostname !== "127.0.0.1") {
  throw new Error("This check runs only against loopback.");
}

const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
await pool.query(`DELETE FROM "ApprovalAction"`);
await pool.query(`DELETE FROM "ApprovalDocumentStep"`);
await pool.query(`DELETE FROM "ApprovalDocument"`);
await pool.query(`DELETE FROM "ApprovalNumber"`);
await pool.query(`DELETE FROM "ApprovalFormStep"`);
await pool.query(`DELETE FROM "ApprovalForm"`);
await pool.query(`DELETE FROM "AttendanceCorrection"`);
await pool.query(`DELETE FROM "AttendanceWaiver"`);
await pool.query(`DELETE FROM "AttendanceDay"`);
await pool.query(`DELETE FROM "Staff" WHERE "username" LIKE 'leave-%'`);
const password = "qa-pass-leave";
const passwordHash = await bcrypt.hash(password, 4);
const origin = new URL(base).origin;
const failures = [];
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function cuid() {
  return `c${randomBytes(12).toString("hex")}`;
}

function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "ok" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const formFields = {
  leave: [
    { key: "applicant", label: "신청자", kind: "name" },
    { key: "rank", label: "직급", kind: "text" },
    { key: "start", label: "시작일", kind: "date" },
    { key: "end", label: "종료일", kind: "date" },
    { key: "reason", label: "사유", kind: "long" },
  ],
  resign: [
    { key: "applicant", label: "신청자", kind: "name" },
    { key: "rank", label: "직급", kind: "text" },
    { key: "hired", label: "입사일", kind: "date" },
    { key: "wish", label: "사직 희망일", kind: "date" },
    { key: "reason", label: "사유", kind: "long" },
  ],
};

const people = [
  ["leave-owner", "검수대표", "SUPER_ADMIN", "대표", "2020-01-15"],
  ["leave-manager", "검수관리", "MANAGER", "관리자", "2020-03-01"],
  ["leave-employee", "연차이하", "EMPLOYEE", "디자이너", "2026-01-31"],
  ["leave-short", "잔여부족", "EMPLOYEE", "사원", today],
  ["leave-nohire", "입사없음", "EMPLOYEE", "사원", ""],
  ["leave-other", "다른사원", "EMPLOYEE", "사원", "2024-06-01"],
];
const staff = {};
for (const [username, name, role, title, hireDate] of people) {
  const id = cuid();
  await pool.query(
    `INSERT INTO "Staff" ("id", "username", "passwordHash", "name", "role", "title", "hireDate", "active", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"StaffRole", $6, $7, true, NOW())`,
    [id, username, passwordHash, name, role, title, hireDate],
  );
  staff[username] = { id, name, title };
}

for (const [key, name, body] of [
  ["leave", "휴가신청서", "신청 기간의 평일만 연차에서 뺍니다."],
  ["resign", "사직서", "계정은 끄지 않습니다."],
  ["handoff", "업무 인수인계서", "업무는 옮기지 않습니다."],
]) {
  await pool.query(
    `INSERT INTO "ApprovalForm" ("id", "key", "name", "body", "fields", "active", "builtin", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::jsonb, true, true, NOW())`,
    [`aprform_${key}`, key, name, body, JSON.stringify(formFields[key] ?? formFields.leave)],
  );
}
const forms = Object.fromEntries(
  (await pool.query(`SELECT "id", "key" FROM "ApprovalForm"`)).rows.map((row) => [row.key, row.id]),
);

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
  const response = await fetch(`${base}${path}`, { headers: { cookie }, redirect: "manual" });
  return { status: response.status, text: await response.text(), location: response.headers.get("location") ?? "" };
}

async function fieldKeys(formKey) {
  const row = await pool.query(`SELECT "fields" FROM "ApprovalForm" WHERE "key" = $1`, [formKey]);
  const map = {};
  for (const field of row.rows[0].fields) map[field.label] = field.key;
  return map;
}

function leaveBody(keys, token, start, end, reason) {
  return {
    formId: forms.leave,
    clientToken: token,
    body: "연차 검수",
    values: {
      [keys["신청자"]]: "위조신청자",
      [keys["직급"]]: "위조직급",
      [keys["시작일"]]: start,
      [keys["종료일"]]: end,
      [keys["사유"]]: reason,
    },
    staffId: staff["leave-other"].id,
    applicant: "위조신청자",
    submitterId: staff["leave-other"].id,
  };
}

async function saveLine(steps) {
  return api(owner.cookie, "POST", "/api/erp/approvals/forms", {
    id: forms.leave,
    name: "휴가신청서",
    labels: "신청자, 직급, 시작일, 종료일, 사유",
    body: "신청 기간의 평일만 연차에서 뺍니다.",
    active: true,
    steps,
  });
}

const owner = await login("leave-owner");
const manager = await login("leave-manager");
const employee = await login("leave-employee");
const short = await login("leave-short");
const nohire = await login("leave-nohire");
const other = await login("leave-other");
check("login", [owner, manager, employee, short, nohire, other].every((row) => row.status === 200 && row.cookie.includes("mz_staff=")));

const roleLine = [{ kind: "ROLE", role: "MANAGER" }, { kind: "ROLE", role: "SUPER_ADMIN" }];
check("save leave line", (await saveLine(roleLine)).status === 200);
let leaveKeys = await fieldKeys("leave");

const ownerDay = await page(owner.cookie, "/erp/calendar?month=2026-12&day=2026-12-16");
const employeeDay = await page(employee.cookie, "/erp/calendar?month=2026-12&day=2026-12-16");
check("owner calendar has no leave plus", ownerDay.status === 200 && !ownerDay.text.includes("휴가 신청 열기") && !ownerDay.text.includes(">휴가신청<"));
check("employee calendar offers leave", employeeDay.status === 200 && employeeDay.text.includes("휴가 신청 열기"));

const prefilled = await page(employee.cookie, `/erp/approvals?date=2026-12-16&applicant=${encodeURIComponent("검수관리")}&staffId=${staff["leave-other"].id}`);
check(
  "calendar date prefills the signed-in person",
  prefilled.status === 200
    && prefilled.text.includes("value=\"2026-12-16\"")
    && prefilled.text.includes("value=\"연차이하\"")
    && prefilled.text.includes("value=\"디자이너\"")
    && !prefilled.text.includes("value=\"검수관리\"")
    && !prefilled.text.includes("value=\"위조신청자\""),
);

const fiveToken = randomUUID();
const filed = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, fiveToken, "2026-12-14", "2026-12-18", "평일다섯검수"));
check("file five weekdays", filed.status === 200 && Boolean(filed.data?.id), filed.data?.message);
const again = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, fiveToken, "2026-12-14", "2026-12-18", "평일다섯검수"));
check("same submit token stays one document", again.status === 200 && again.data?.id === filed.data?.id);

const beforeApproval = await api(employee.cookie, "GET", "/api/erp/calendar?month=2026-12");
check("pending leave is not on the calendar", beforeApproval.status === 200 && !(beforeApproval.data?.leaveDates ?? []).includes("2026-12-14"));
const pendingLeave = await api(employee.cookie, "GET", "/api/erp/leave");
check("pending leave is not used", pendingLeave.status === 200 && pendingLeave.data?.used === 0, JSON.stringify(pendingLeave.data?.used));

const managerStep = await api(manager.cookie, "POST", `/api/erp/approvals/${filed.data.id}`, { action: "approve", comment: "1단계" });
check("manager approves first step", managerStep.status === 200 && managerStep.data?.status === "PENDING");
const stillPending = await api(employee.cookie, "GET", "/api/erp/leave");
check("partial approval does not deduct", stillPending.data?.used === 0);
const ownerStep = await api(owner.cookie, "POST", `/api/erp/approvals/${filed.data.id}`, { action: "approve", comment: "최종" });
check("owner final approval", ownerStep.status === 200 && ownerStep.data?.status === "APPROVED");

const stored = await pool.query(`SELECT "values", "fields", "formKey", "status" FROM "ApprovalDocument" WHERE "id" = $1`, [filed.data.id]);
const storedValues = stored.rows[0]?.values ?? {};
check(
  "stored applicant and rank come from the login",
  stored.rows[0]?.formKey === "leave"
    && stored.rows[0]?.status === "APPROVED"
    && storedValues[leaveKeys["신청자"]] === "연차이하"
    && storedValues[leaveKeys["직급"]] === "디자이너"
    && storedValues._weekdays === "5",
  JSON.stringify(storedValues),
);

const fiveDates = weekdayDates("2026-12-14", "2026-12-18") ?? [];
const afterFive = await api(employee.cookie, "GET", "/api/erp/calendar?month=2026-12");
const leaveDates = afterFive.data?.leaveDates ?? [];
check(
  "five weekday cells",
  fiveDates.length === 5 && fiveDates.every((date) => leaveDates.includes(date)) && !leaveDates.includes("2026-12-19") && !leaveDates.includes("2026-12-20"),
  leaveDates.join(","),
);
const usedFive = await api(employee.cookie, "GET", "/api/erp/leave");
const expectedAccrued = accruedLeave("2026-01-31", today);
check("used five and accrual follows hire date", usedFive.data?.used === 5 && usedFive.data?.accrued === expectedAccrued && expectedAccrued >= 10, `used ${usedFive.data?.used} accrued ${usedFive.data?.accrued} expected ${expectedAccrued} today ${today}`);
check("employee leave api ignores another staff id", (await api(employee.cookie, "GET", `/api/erp/leave?staffId=${staff["leave-other"].id}`)).data?.staffId === staff["leave-employee"].id);

const retry = await api(owner.cookie, "POST", `/api/erp/approvals/${filed.data.id}`, { action: "approve", comment: "다시" });
const usedAfterRetry = await api(employee.cookie, "GET", "/api/erp/leave");
const actionCount = await pool.query(`SELECT count(*)::int AS n FROM "ApprovalAction" WHERE "documentId" = $1`, [filed.data.id]);
check("approval retry does not deduct again", retry.status === 409 && usedAfterRetry.data?.used === 5 && actionCount.rows[0].n === 2, `${retry.status} used ${usedAfterRetry.data?.used} actions ${actionCount.rows[0].n}`);

const weekend = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2026-12-19", "2026-12-21", "주말건너검수"));
check("file weekend span", weekend.status === 200, weekend.data?.message);
check("manager weekend", (await api(manager.cookie, "POST", `/api/erp/approvals/${weekend.data.id}`, { action: "approve" })).status === 200);
check("owner weekend", (await api(owner.cookie, "POST", `/api/erp/approvals/${weekend.data.id}`, { action: "approve" })).data?.status === "APPROVED");
const afterWeekend = await api(employee.cookie, "GET", "/api/erp/calendar?month=2026-12");
const weekendDates = afterWeekend.data?.leaveDates ?? [];
check(
  "weekend days are skipped and the earlier approval remains",
  weekendDates.includes("2026-12-21")
    && !weekendDates.includes("2026-12-19")
    && !weekendDates.includes("2026-12-20")
    && fiveDates.every((date) => weekendDates.includes(date)),
  weekendDates.join(","),
);
const usedSix = await api(employee.cookie, "GET", "/api/erp/leave");
const usedSixAgain = await api(employee.cookie, "GET", "/api/erp/leave");
check("two approved documents add once", usedSix.data?.used === 6 && usedSixAgain.data?.used === 6, String(usedSix.data?.used));

const rejected = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2026-12-23", "2026-12-23", "반려검수"));
check("file reject case", rejected.status === 200, rejected.data?.message);
check("reject", (await api(manager.cookie, "POST", `/api/erp/approvals/${rejected.data.id}`, { action: "reject", comment: "반려" })).data?.status === "REJECTED");
const withdrawn = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2026-12-24", "2026-12-24", "회수검수"));
check("withdraw", (await api(employee.cookie, "POST", `/api/erp/approvals/${withdrawn.data.id}`, { action: "withdraw" })).data?.status === "WITHDRAWN");
const afterClosed = await api(employee.cookie, "GET", "/api/erp/leave");
const closedDates = (await api(employee.cookie, "GET", "/api/erp/calendar?month=2026-12")).data?.leaveDates ?? [];
check("rejected and withdrawn stay out", afterClosed.data?.used === 6 && !closedDates.includes("2026-12-23") && !closedDates.includes("2026-12-24"), `used ${afterClosed.data?.used}`);

check("secret line", (await saveLine([{ kind: "STAFF", staffId: staff["leave-other"].id }])).status === 200);
leaveKeys = await fieldKeys("leave");
const secret = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2026-12-22", "2026-12-22", "비밀사유검수"));
check("file secret leave", secret.status === 200, secret.data?.message);
check("other employee approves secret leave", (await api(other.cookie, "POST", `/api/erp/approvals/${secret.data.id}`, { action: "approve" })).data?.status === "APPROVED");
const managerDay = await page(manager.cookie, "/erp/calendar?month=2026-12&day=2026-12-22");
const managerDoc = await page(manager.cookie, `/erp/approvals/list/${secret.data.id}`);
check(
  "manager sees the leave mark without the reason or document",
  managerDay.status === 200
    && managerDay.text.includes("연차이하 · 휴가")
    && !managerDay.text.includes("비밀사유검수")
    && managerDoc.status === 404,
  `day ${managerDay.status} doc ${managerDoc.status}`,
);
const otherDoc = await page(other.cookie, `/erp/approvals/list/${secret.data.id}`);
check("approver can open the document", otherDoc.status === 200 && otherDoc.text.includes("비밀사유검수"));
check("secret day counts once", (await api(employee.cookie, "GET", "/api/erp/leave")).data?.used === 7);

const otherLeave = await api(other.cookie, "GET", `/api/erp/leave?staffId=${staff["leave-employee"].id}`);
const otherPage = await page(other.cookie, `/erp/leave?staffId=${staff["leave-employee"].id}`);
const otherCalendar = await page(other.cookie, "/erp/calendar?month=2026-12&day=2026-12-16");
const otherFive = await page(other.cookie, `/erp/approvals/list/${filed.data.id}`);
check("other leave api is their own", otherLeave.status === 200 && otherLeave.data?.staffId === staff["leave-other"].id && otherLeave.data?.used === 0, JSON.stringify({ id: otherLeave.data?.staffId, used: otherLeave.data?.used }));
check(
  "other employee cannot see this leave, reason, or document",
  otherPage.status === 200
    && !otherPage.text.includes("평일다섯검수")
    && !otherPage.text.includes("비밀사유검수")
    && !otherPage.text.includes("연차이하")
    && !otherCalendar.text.includes("연차이하")
    && !otherCalendar.text.includes("평일다섯검수")
    && otherFive.status === 404,
  `page ${otherPage.status} doc ${otherFive.status}`,
);

const shortPage = await page(short.cookie, "/erp/approvals?date=2026-12-16");
const shortFile = await api(short.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2026-12-16", "2026-12-16", "잔여부족검수"));
const shortLeave = await api(short.cookie, "GET", "/api/erp/leave");
check(
  "short balance warns and still files",
  shortPage.text.includes("잔여 연차 0일, 신청 1일(평일). 부족해도 상신할 수 있습니다.")
    && shortFile.status === 200
    && shortLeave.data?.accrued === 0
    && shortLeave.data?.used === 0,
  shortFile.data?.message,
);

const missingPage = await page(nohire.cookie, "/erp/leave");
const missingApi = await api(nohire.cookie, "GET", "/api/erp/leave");
check(
  "missing hire date asks for confirmation",
  missingApi.data?.accrued === null
    && missingApi.data?.remaining === null
    && missingPage.text.includes("입사일 확인이 필요합니다")
    && missingPage.text.includes("확인 필요")
    && missingPage.text.includes("입사일 기준 1개월당 1개가 생성됩니다."),
);

const attendanceBefore = await pool.query(`SELECT count(*)::int AS n FROM "AttendanceDay" WHERE "staffId" = $1`, [staff["leave-employee"].id]);
check("leave approval did not create attendance", attendanceBefore.rows[0].n === 0);
check("clock in", (await api(employee.cookie, "POST", "/api/erp/calendar", { action: "in" })).status === 200);
check("clock out", (await api(employee.cookie, "POST", "/api/erp/calendar", { action: "out" })).status === 200);
const day = await pool.query(`SELECT "id", "clockInAt", "clockOutAt" FROM "AttendanceDay" WHERE "staffId" = $1`, [staff["leave-employee"].id]);
check("one attendance row", day.rows.length === 1 && day.rows[0].clockOutAt, String(day.rows.length));
const originalIn = day.rows[0]?.clockInAt?.toISOString?.() ?? "";
check("correction request", (await api(employee.cookie, "POST", "/api/erp/calendar", { action: "request", dayId: day.rows[0].id, start: "09:10", end: "18:00" })).status === 200);
const correction = await pool.query(`SELECT "id" FROM "AttendanceCorrection" WHERE "dayId" = $1 AND "status" = 'PENDING'`, [day.rows[0].id]);
check("owner applies correction", (await api(owner.cookie, "POST", "/api/erp/calendar", { action: "decide", correctionId: correction.rows[0]?.id, accept: true })).status === 200);
const afterCorrection = await pool.query(
  `SELECT d."clockInAt", d."clockOutAt", c."status", c."beforeIn", c."beforeOut"
   FROM "AttendanceDay" d JOIN "AttendanceCorrection" c ON c."dayId" = d."id"
   WHERE d."id" = $1`,
  [day.rows[0].id],
);
const history = await page(employee.cookie, `/erp/calendar?month=${today.slice(0, 7)}&day=${today}`);
check(
  "attendance original and correction history remain",
  afterCorrection.rows.length === 1
    && afterCorrection.rows[0].status === "APPLIED"
    && afterCorrection.rows[0].beforeIn.toISOString() === originalIn
    && afterCorrection.rows[0].clockInAt.toISOString() !== originalIn
    && history.text.includes("원래")
    && history.text.includes("연차이하 · 휴가"),
  history.status,
);
check("correction did not change used leave", (await api(employee.cookie, "GET", "/api/erp/leave")).data?.used === 7);

check("save resign line", (await api(owner.cookie, "POST", "/api/erp/approvals/forms", {
  id: forms.resign,
  name: "사직서",
  labels: "신청자, 직급, 입사일, 사직 희망일, 사유",
  body: "계정은 끄지 않습니다.",
  active: true,
  steps: roleLine,
})).status === 200);
const resignKeys = await fieldKeys("resign");
const resign = await api(employee.cookie, "POST", "/api/erp/approvals", {
  formId: forms.resign,
  clientToken: randomUUID(),
  body: "사직 검수",
  values: {
    [resignKeys["신청자"]]: "위조신청자",
    [resignKeys["직급"]]: "위조직급",
    [resignKeys["입사일"]]: "2026-01-31",
    [resignKeys["사직 희망일"]]: "2027-01-31",
    [resignKeys["사유"]]: "사직검수",
  },
});
check("file resign", resign.status === 200, resign.data?.message);
check("approve resign", (await api(manager.cookie, "POST", `/api/erp/approvals/${resign.data.id}`, { action: "approve" })).status === 200);
check("final resign", (await api(owner.cookie, "POST", `/api/erp/approvals/${resign.data.id}`, { action: "approve" })).data?.status === "APPROVED");
const active = await pool.query(`SELECT "active" FROM "Staff" WHERE "id" = $1`, [staff["leave-employee"].id]);
const january = (await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? [];
check("resign does not deactivate or count as leave", active.rows[0].active === true && (await api(employee.cookie, "GET", "/api/erp/leave")).data?.used === 7 && !january.includes("2027-01-31"));

const liveFields = JSON.stringify([{ key: "x", label: "메모", kind: "text" }]);
await pool.query(`UPDATE "ApprovalForm" SET "fields" = $2::jsonb WHERE "id" = $1`, [forms.leave, liveFields]);
const afterFormChange = await api(employee.cookie, "GET", "/api/erp/leave");
const snapshotFields = await pool.query(`SELECT "fields" FROM "ApprovalDocument" WHERE "id" = $1`, [filed.data.id]);
check(
  "approved leave keeps the filed form",
  afterFormChange.data?.used === 7
    && JSON.stringify(snapshotFields.rows[0].fields).includes("시작일")
    && !JSON.stringify(snapshotFields.rows[0].fields).includes("메모"),
  `used ${afterFormChange.data?.used}`,
);
await pool.query(`UPDATE "ApprovalForm" SET "fields" = $2::jsonb WHERE "id" = $1`, [forms.leave, JSON.stringify(formFields.leave)]);

check("restore role line", (await saveLine(roleLine)).status === 200);
leaveKeys = await fieldKeys("leave");

async function approveFinal(id) {
  const first = await api(manager.cookie, "POST", `/api/erp/approvals/${id}`, { action: "approve", comment: "1단계" });
  const final = await api(owner.cookie, "POST", `/api/erp/approvals/${id}`, { action: "approve", comment: "최종" });
  return { first, final };
}

function dateCounts(dates) {
  const counts = {};
  for (const date of dates) counts[date] = (counts[date] ?? 0) + 1;
  return counts;
}

const beforeOverlap = await api(employee.cookie, "GET", "/api/erp/leave");
const monWed = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-04", "2027-01-06", "월수겹침"));
check("overlap first step does not deduct", monWed.status === 200 && (await api(manager.cookie, "POST", `/api/erp/approvals/${monWed.data.id}`, { action: "approve", comment: "1단계" })).data?.status === "PENDING" && (await api(employee.cookie, "GET", "/api/erp/leave")).data?.used === beforeOverlap.data.used);
const monWedFinal = await api(owner.cookie, "POST", `/api/erp/approvals/${monWed.data.id}`, { action: "approve", comment: "최종" });
const wedFri = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-06", "2027-01-08", "수금겹침"));
const wedFriFinal = await approveFinal(wedFri.data.id);
const overlapLeave = await api(employee.cookie, "GET", "/api/erp/leave");
const overlapDocs = (overlapLeave.data?.uses ?? []).filter((row) => row.reason === "월수겹침" || row.reason === "수금겹침");
const overlapCalendar = dateCounts((await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? []);
const overlapDays = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"];
check(
  "monday-wednesday and wednesday-friday count five days once",
  monWedFinal.data?.status === "APPROVED"
    && wedFriFinal.final.data?.status === "APPROVED"
    && overlapLeave.data?.used === beforeOverlap.data.used + 5
    && overlapDocs.map((row) => row.days).join() === "3,3"
    && overlapDays.every((date) => overlapCalendar[date] === 1)
    && overlapCalendar["2027-01-09"] === undefined
    && overlapCalendar["2027-01-10"] === undefined,
  `used ${overlapLeave.data?.used} docs ${overlapDocs.map((row) => row.days).join()} dates ${JSON.stringify(overlapCalendar)}`,
);
const overlapRetry = await api(owner.cookie, "POST", `/api/erp/approvals/${monWed.data.id}`, { action: "approve", comment: "다시" });
const monWedStored = await pool.query(`SELECT "values", "status" FROM "ApprovalDocument" WHERE "id" = $1`, [monWed.data.id]);
const monWedActions = await pool.query(`SELECT count(*)::int AS n FROM "ApprovalAction" WHERE "documentId" = $1`, [monWed.data.id]);
check(
  "overlap retry keeps the filed days and history",
  overlapRetry.status === 409
    && monWedStored.rows[0].status === "APPROVED"
    && monWedStored.rows[0].values._weekdays === "3"
    && monWedActions.rows[0].n === 2
    && (await api(employee.cookie, "GET", "/api/erp/leave")).data?.used === beforeOverlap.data.used + 5,
);

const sameA = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-11", "2027-01-13", "같은기간하나"));
const sameB = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-11", "2027-01-13", "같은기간둘"));
check("same span both approved", (await approveFinal(sameA.data.id)).final.data?.status === "APPROVED" && (await approveFinal(sameB.data.id)).final.data?.status === "APPROVED");
const sameLeave = await api(employee.cookie, "GET", "/api/erp/leave");
const sameCalendar = dateCounts((await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? []);
check(
  "two documents for the same days count once",
  sameLeave.data?.used === beforeOverlap.data.used + 8
    && ["2027-01-11", "2027-01-12", "2027-01-13"].every((date) => sameCalendar[date] === 1),
  `used ${sameLeave.data?.used}`,
);

const friMon = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-15", "2027-01-18", "금월주말"));
const monTue = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-18", "2027-01-19", "월화이음"));
check("weekend span approved", (await approveFinal(friMon.data.id)).final.data?.status === "APPROVED" && (await approveFinal(monTue.data.id)).final.data?.status === "APPROVED");
const weekendLeave = await api(employee.cookie, "GET", "/api/erp/leave");
const weekendCalendar = dateCounts((await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? []);
check(
  "a span with a weekend shares only the weekday",
  weekendLeave.data?.used === beforeOverlap.data.used + 11
    && weekendCalendar["2027-01-15"] === 1
    && weekendCalendar["2027-01-18"] === 1
    && weekendCalendar["2027-01-19"] === 1
    && weekendCalendar["2027-01-16"] === undefined
    && weekendCalendar["2027-01-17"] === undefined,
  `used ${weekendLeave.data?.used}`,
);

const pendingOverlap = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-19", "2027-01-20", "대기겹침"));
const rejectedOverlap = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-20", "2027-01-20", "반려겹침"));
const withdrawnOverlap = await api(employee.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-21", "2027-01-21", "회수겹침"));
check("reject overlapping day", (await api(manager.cookie, "POST", `/api/erp/approvals/${rejectedOverlap.data.id}`, { action: "reject", comment: "반려" })).data?.status === "REJECTED");
check("withdraw overlapping day", (await api(employee.cookie, "POST", `/api/erp/approvals/${withdrawnOverlap.data.id}`, { action: "withdraw" })).data?.status === "WITHDRAWN");
const closedOverlap = await api(employee.cookie, "GET", "/api/erp/leave");
const closedCalendar = (await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? [];
check(
  "pending rejected and withdrawn dates stay out",
  pendingOverlap.status === 200
    && closedOverlap.data?.used === beforeOverlap.data.used + 11
    && !closedCalendar.includes("2027-01-20")
    && !closedCalendar.includes("2027-01-21"),
  `used ${closedOverlap.data?.used}`,
);

const otherSpan = await api(other.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2027-01-04", "2027-01-06", "다른직원겹침"));
check("other employee span approved", (await approveFinal(otherSpan.data.id)).final.data?.status === "APPROVED");
const employeeAfterOther = await api(employee.cookie, "GET", "/api/erp/leave");
const otherAfter = await api(other.cookie, "GET", "/api/erp/leave");
const managerJanuary = await page(manager.cookie, "/erp/calendar?month=2027-01&day=2027-01-04");
const employeeJanuary = dateCounts((await api(employee.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? []);
const managerJanuaryDates = dateCounts((await api(manager.cookie, "GET", "/api/erp/calendar?month=2027-01")).data?.leaveDates ?? []);
check(
  "another employee is counted separately and shown once",
  employeeAfterOther.data?.used === beforeOverlap.data.used + 11
    && otherAfter.data?.used === 3
    && otherAfter.data?.staffId === staff["leave-other"].id
    && employeeJanuary["2027-01-04"] === 1
    && managerJanuaryDates["2027-01-04"] === 2
    && managerJanuary.text.includes("연차이하 · 휴가")
    && managerJanuary.text.includes("다른사원 · 휴가")
    && !otherAfter.data.uses.some((row) => row.reason === "월수겹침"),
  `employee ${employeeAfterOther.data?.used} other ${otherAfter.data?.used} manager ${managerJanuaryDates["2027-01-04"]}`,
);

const originalDoc = await pool.query(`SELECT "values", "fields", "status" FROM "ApprovalDocument" WHERE "id" = $1`, [filed.data.id]);
const originalStart = originalDoc.rows[0].fields.find((field) => field.label === "시작일")?.key;
const originalActions = await pool.query(`SELECT count(*)::int AS n FROM "ApprovalAction" WHERE "documentId" = $1`, [filed.data.id]);
check(
  "the earlier approved document and its history stay",
  originalDoc.rows[0].status === "APPROVED"
    && originalDoc.rows[0].values._weekdays === "5"
    && originalDoc.rows[0].values[originalStart] === "2026-12-14"
    && originalActions.rows[0].n === 2,
);

const finalLeave = await api(employee.cookie, "GET", "/api/erp/leave");
const listed = (finalLeave.data?.uses ?? []).reduce((sum, row) => sum + row.days, 0);
const warningPage = await page(employee.cookie, "/erp/approvals?date=2027-01-20");
check(
  "leave page and filing warning share the counted balance",
  listed > finalLeave.data.used
    && warningPage.text.includes(`잔여 연차 ${finalLeave.data.remaining}일, 신청 1일(평일). 부족해도 상신할 수 있습니다.`)
    && warningPage.text.includes("부족해도 상신할 수 있습니다."),
  `listed ${listed} used ${finalLeave.data?.used} remaining ${finalLeave.data?.remaining}`,
);

const leavePage = await page(employee.cookie, "/erp/leave");
check(
  "leave page lists own usage and a new tab",
  leavePage.status === 200
    && leavePage.text.includes("발생")
    && leavePage.text.includes("사용")
    && leavePage.text.includes("잔여")
    && leavePage.text.includes("평일다섯검수")
    && leavePage.text.includes("월수겹침")
    && leavePage.text.includes("겹치는 평일은 사용 합계에서 한 번만 셉니다.")
    && leavePage.text.includes(`href="/erp/approvals/list/${filed.data.id}"`)
    && leavePage.text.includes('target="_blank"')
    && leavePage.text.includes("입사일 기준 1개월당 1개가 생성됩니다."),
);

function shiftDate(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const boundary = weekdayDates("2025-12-29", "2026-01-02") ?? [];
const boundaryAgain = weekdayDates("2025-12-31", "2026-01-02") ?? [];
check("boundary weekdays", boundary.join() === "2025-12-29,2025-12-30,2025-12-31,2026-01-01,2026-01-02" && boundaryAgain.join() === "2025-12-31,2026-01-01,2026-01-02");
const yearEnd = await api(other.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2025-12-29", "2026-01-02", "연말연초"));
const yearEndAgain = await api(other.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), "2025-12-31", "2026-01-02", "연말겹침"));
check("year spanning leave approved", (await approveFinal(yearEnd.data.id)).final.data?.status === "APPROVED" && (await approveFinal(yearEndAgain.data.id)).final.data?.status === "APPROVED");
const futureStart = shiftDate(today, 1);
const futureEnd = shiftDate(today, 10);
const futureDays = weekdayDates(futureStart, futureEnd) ?? [];
const futureLeave = await api(other.cookie, "POST", "/api/erp/approvals", leaveBody(leaveKeys, randomUUID(), futureStart, futureEnd, "미래제외"));
check("future leave approved", futureDays.length > 0 && futureDays.every((date) => date > today) && (await approveFinal(futureLeave.data.id)).final.data?.status === "APPROVED");

const other2025 = await api(other.cookie, "GET", "/api/erp/leave?year=2025");
const other2026 = await api(other.cookie, "GET", `/api/erp/leave?year=2026&staffId=${staff["leave-employee"].id}`);
const accruedEnd2025 = accruedLeave("2024-06-01", "2025-12-31");
const accruedNow = accruedLeave("2024-06-01", today);
const opening2026 = accruedEnd2025 - 3;
const accrued2026 = accruedNow - accruedEnd2025;
check(
  "year summary splits the boundary once and keeps last year's remainder as the opening",
  other2025.data?.summary?.asOf === "2025-12-31"
    && other2025.data.summary.used === 3
    && other2026.data?.staffId === staff["leave-other"].id
    && other2026.data.summary.asOf === today
    && other2026.data.summary.used === 2
    && opening2026 > 0
    && other2026.data.summary.opening === opening2026
    && other2026.data.summary.accrued === accrued2026
    && other2026.data.summary.remaining === opening2026 + accrued2026 - 2
    && other2026.data.used > other2026.data.summary.used
    && !other2026.data.uses.some((row) => row.reason === "평일다섯검수"),
  JSON.stringify({ y2025: other2025.data?.summary, y2026: other2026.data?.summary, used: other2026.data?.used, opening2026, accrued2026 }),
);

const employeeDates = [
  ...(weekdayDates("2026-12-14", "2026-12-18") ?? []),
  ...(weekdayDates("2026-12-19", "2026-12-21") ?? []),
  ...(weekdayDates("2026-12-22", "2026-12-22") ?? []),
  ...(weekdayDates("2027-01-04", "2027-01-08") ?? []),
  ...(weekdayDates("2027-01-11", "2027-01-13") ?? []),
  ...(weekdayDates("2027-01-15", "2027-01-19") ?? []),
];
const employeeYearUsed = new Set(employeeDates.filter((date) => date <= today && date.startsWith(`${today.slice(0, 4)}-`))).size;
const employeeNow = await api(employee.cookie, "GET", "/api/erp/leave?year=2026");
const employeePast = await api(employee.cookie, "GET", `/api/erp/leave?year=2025&staffId=${staff["leave-other"].id}`);
const employeeAccrued = accruedLeave("2026-01-31", today);
check(
  "month-end hire keeps this year's accrual separate and drops future dates",
  employeeDates.some((date) => date > today)
    && employeeYearUsed < employeeNow.data.used
    && employeeNow.data.staffId === staff["leave-employee"].id
    && employeeNow.data.summary.asOf === today
    && employeeNow.data.summary.opening === 0
    && employeeNow.data.summary.accrued === employeeAccrued
    && employeeNow.data.summary.used === employeeYearUsed
    && employeeNow.data.summary.remaining === employeeAccrued - employeeYearUsed
    && employeePast.data.summary.asOf === "2025-12-31"
    && employeePast.data.summary.opening === 0
    && employeePast.data.summary.accrued === 0
    && employeePast.data.summary.used === 0
    && employeePast.data.summary.remaining === 0
    && employeePast.data.used === employeeNow.data.used
    && !employeePast.data.uses.some((row) => row.reason === "연말연초"),
  JSON.stringify({ summary: employeeNow.data?.summary, past: employeePast.data?.summary, lifetime: employeeNow.data?.used, employeeYearUsed }),
);
function visible(html) {
  return html.replace(/<!--.*?-->/g, "");
}

const employeePastPage = await page(employee.cookie, "/erp/leave?year=2025");
const employeePastText = visible(employeePastPage.text);
check(
  "past year page shows 31 December and says this is not a stored settlement",
  employeePastPage.status === 200
    && employeePastText.includes("기준일 2025-12-31")
    && employeePastText.includes("시작 잔여")
    && employeePastText.includes("그해 발생")
    && employeePastText.includes("기준일 잔여")
    && employeePastText.includes("저장된 확정본이 아닙니다.")
    && employeePastText.includes("평일다섯검수")
    && !employeePastText.includes("연말연초"),
);
const missingYear = await api(nohire.cookie, "GET", "/api/erp/leave?year=2024&staffId=" + staff["leave-employee"].id);
const missingYearPage = await page(nohire.cookie, "/erp/leave?year=2024");
const missingYearText = visible(missingYearPage.text);
check(
  "missing hire date stays unconfirmed for the selected year and cannot read someone else",
  missingYear.data?.staffId === staff["leave-nohire"].id
    && missingYear.data?.summary?.opening === null
    && missingYear.data.summary.accrued === null
    && missingYear.data.summary.remaining === null
    && missingYear.data.summary.asOf === "2024-12-31"
    && missingYear.data.summary.used === 0
    && missingYearText.includes("기준일 2024-12-31")
    && missingYearText.includes("확인 필요")
    && missingYearText.includes("입사일 확인이 필요합니다")
    && !missingYearText.includes("평일다섯검수"),
  JSON.stringify(missingYear.data?.summary),
);

await pool.end();
if (failures.length) {
  console.error(`LEAVE_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("LEAVE_OK");
