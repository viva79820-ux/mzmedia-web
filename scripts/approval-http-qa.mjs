import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";

const base = process.env.QA_BASE;
const databaseUrl = process.env.DATABASE_URL;
if (!base || !databaseUrl) throw new Error("QA_BASE and DATABASE_URL are required");

const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
const password = "qa-pass-4";
const passwordHash = await bcrypt.hash(password, 4);
const origin = new URL(base).origin;
const failures = [];
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const [year, month, day] = today.split("-").map(Number);

function cuid() {
  return `c${randomBytes(12).toString("hex")}`;
}

function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "ok" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const people = [
  ["approval-owner", "정하늘", "SUPER_ADMIN"],
  ["approval-manager", "김도윤", "MANAGER"],
  ["approval-employee", "이하은", "EMPLOYEE"],
  ["approval-outsider", "박서준", "EMPLOYEE"],
];
const staff = {};
for (const [username, name, role] of people) {
  const id = cuid();
  await pool.query(
    `INSERT INTO "Staff" ("id", "username", "passwordHash", "name", "role", "active", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"StaffRole", true, NOW())`,
    [id, username, passwordHash, name, role],
  );
  staff[username] = { id, name };
}

const forms = Object.fromEntries(
  (await pool.query(`SELECT "id", "key", "name", "fields" FROM "ApprovalForm" ORDER BY "name"`)).rows.map((row) => [row.key, row]),
);
const expected = {
  leave: ["신청자", "직급", "시작일", "종료일", "사유"],
  resign: ["신청자", "직급", "입사일", "사직 희망일", "사유"],
  handoff: ["인계자", "인수자", "인계일", "담당 업무", "진행 중 업무", "자료 위치"],
};
check(
  "builtin forms",
  ["leave", "resign", "handoff"].every((key) => forms[key] && JSON.stringify(forms[key].fields.map((field) => field.label)) === JSON.stringify(expected[key])),
  Object.values(forms).map((form) => form.name).join(", "),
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
  return { status: response.status, text: await response.text() };
}

const owner = await login("approval-owner");
const manager = await login("approval-manager");
const employee = await login("approval-employee");
const outsider = await login("approval-outsider");
check("login", [owner, manager, employee, outsider].every((row) => row.status === 200 && row.cookie.includes("mz_staff=")));

const roleLine = [
  { kind: "ROLE", role: "MANAGER" },
  { kind: "ROLE", role: "SUPER_ADMIN" },
];
const personLine = [
  { kind: "STAFF", staffId: staff["approval-outsider"].id },
  { kind: "ROLE", role: "SUPER_ADMIN" },
];

async function saveForm(cookie, key, steps) {
  const form = forms[key];
  return api(cookie, "POST", "/api/erp/approvals/forms", {
    id: form.id,
    name: form.name,
    labels: expected[key].join(", "),
    body: `${form.name} 본문`,
    active: true,
    steps,
  });
}

const employeeSave = await saveForm(employee.cookie, "leave", roleLine);
check("employee cannot save a form", employeeSave.status === 403, String(employeeSave.status));
const emptyLine = await saveForm(owner.cookie, "leave", []);
check("empty line is rejected", emptyLine.status === 400, emptyLine.data?.message);

const savedLeave = await saveForm(owner.cookie, "leave", roleLine);
const savedResign = await saveForm(owner.cookie, "resign", roleLine);
const savedHandoff = await saveForm(owner.cookie, "handoff", personLine);
check("owner saves three lines", savedLeave.status === 200 && savedResign.status === 200 && savedHandoff.status === 200, savedLeave.data?.message);

const blocked = await api(employee.cookie, "POST", "/api/erp/approvals", {
  formId: forms.leave.id,
  clientToken: randomUUID(),
  values: {},
  body: "빈 상신",
});
check("empty leave is rejected", blocked.status === 400, blocked.data?.message);

async function fieldMap(key) {
  const row = await pool.query(`SELECT "fields" FROM "ApprovalForm" WHERE "key" = $1`, [key]);
  return row.rows[0].fields;
}

function valuesFor(fields, extra) {
  const values = {};
  for (const field of fields) {
    values[field.key] = extra[field.label] ?? (field.kind === "name" ? "다른사람" : field.kind === "date" ? "2026-12-21" : "내용");
  }
  return values;
}

async function submit(cookie, key, extra, token = randomUUID()) {
  const fields = await fieldMap(key);
  const form = forms[key];
  return api(cookie, "POST", "/api/erp/approvals", {
    formId: form.id,
    clientToken: token,
    values: valuesFor(fields, extra),
    body: `${form.name} 본문 제출`,
  });
}

const weekend = await submit(employee.cookie, "leave", { 시작일: "2026-12-26", 종료일: "2026-12-27", 사유: "주말" });
check("weekend leave is rejected", weekend.status === 400, weekend.data?.message);

const leaveToken = randomUUID();
const leaveExtra = { 직급: "디자이너", 시작일: "2026-12-21", 종료일: "2026-12-23", 사유: "개인 사유" };
const [firstLeave, secondLeave] = await Promise.all([
  submit(employee.cookie, "leave", leaveExtra, leaveToken),
  submit(employee.cookie, "leave", { ...leaveExtra, 사유: "다른 사유" }, leaveToken),
]);
check(
  "duplicate submit returns one document",
  firstLeave.status === 200 && secondLeave.status === 200 && firstLeave.data.id === secondLeave.data.id,
  `${firstLeave.status}/${secondLeave.status}`,
);
const leaveCount = await pool.query(`SELECT COUNT(*)::int AS count FROM "ApprovalDocument" WHERE "clientToken" = $1`, [leaveToken]);
check("duplicate submit stores one row", leaveCount.rows[0].count === 1, String(leaveCount.rows[0].count));

const pending = await submit(employee.cookie, "leave", leaveExtra);
const concurrent = await submit(employee.cookie, "leave", leaveExtra);
const rejected = await submit(employee.cookie, "resign", { 직급: "디자이너", 입사일: "2026-02-02", "사직 희망일": "2027-01-31", 사유: "계약 종료" });
const approvedResign = await submit(employee.cookie, "resign", { 직급: "디자이너", 입사일: "2026-02-02", "사직 희망일": "2027-02-28", 사유: "개인 사정" });
const pulled = await submit(employee.cookie, "handoff", { 인수자: "박서준", 인계일: "2026-12-18", "담당 업무": "촬영 자료", "진행 중 업무": "제품 컷", "자료 위치": "공유 드라이브" });
const handed = await submit(employee.cookie, "handoff", { 인수자: "박서준", 인계일: "2026-12-19", "담당 업무": "편집 자료", "진행 중 업무": "자막", "자료 위치": "공유 드라이브" });
const lateWithdraw = await submit(employee.cookie, "leave", leaveExtra);
check(
  "submissions stored",
  [pending, concurrent, rejected, approvedResign, pulled, handed, lateWithdraw].every((row) => row.status === 200 && /^APR-\d{4}-\d{3}$/.test(row.data.number)),
  [pending, concurrent, rejected].map((row) => row.data?.message || row.status).join(", "),
);

const beforeStamp = await pool.query(`SELECT "updatedAt", "active" FROM "Staff" WHERE "id" = $1`, [staff["approval-employee"].id]);
const snapshot = await pool.query(
  `SELECT "order", "label" FROM "ApprovalDocumentStep" WHERE "documentId" = $1 ORDER BY "order"`,
  [firstLeave.data.id],
);
const changed = await saveForm(owner.cookie, "leave", [
  { kind: "STAFF", staffId: staff["approval-outsider"].id },
  { kind: "ROLE", role: "SUPER_ADMIN" },
]);
const snapshotAfter = await pool.query(
  `SELECT "order", "label" FROM "ApprovalDocumentStep" WHERE "documentId" = $1 ORDER BY "order"`,
  [firstLeave.data.id],
);
check("saved line changed", changed.status === 200, changed.data?.message);
check(
  "existing document keeps its line",
  JSON.stringify(snapshot.rows) === JSON.stringify(snapshotAfter.rows) && snapshot.rows.map((row) => row.label).join() === "관리자,대표",
  JSON.stringify(snapshotAfter.rows),
);

const hiddenList = await api(outsider.cookie, "GET", `/api/erp/approvals?year=${year}&month=${month}&day=`);
const hiddenDetail = await api(outsider.cookie, "GET", `/api/erp/approvals/${firstLeave.data.id}`);
const hiddenPage = await page(outsider.cookie, `/erp/approvals/list/${firstLeave.data.id}`);
check("outsider list hides the document", hiddenList.status === 200 && !JSON.stringify(hiddenList.data).includes(firstLeave.data.number));
check("outsider detail is hidden", hiddenDetail.status === 404 && hiddenPage.status === 404, `${hiddenDetail.status}/${hiddenPage.status}`);

const early = await api(owner.cookie, "POST", `/api/erp/approvals/${firstLeave.data.id}`, { action: "approve", comment: "이름만 먼저" });
check("later step cannot approve early", early.status === 403, early.data?.message);
const managerWithdraw = await api(manager.cookie, "POST", `/api/erp/approvals/${pending.data.id}`, { action: "withdraw", comment: "남의 문서" });
check("only the author can withdraw", managerWithdraw.status === 409, managerWithdraw.data?.message);

const stepOne = await api(manager.cookie, "POST", `/api/erp/approvals/${firstLeave.data.id}`, { action: "approve", comment: "1단계 확인" });
check("manager approves the current step", stepOne.status === 200 && stepOne.data.currentStep === 2, stepOne.data?.message);
const again = await api(manager.cookie, "POST", `/api/erp/approvals/${firstLeave.data.id}`, { action: "approve", comment: "한 번 더" });
check("same step cannot be approved twice", again.status === 403 || again.status === 409, `${again.status} ${again.data?.message}`);

const [raceA, raceB] = await Promise.all([
  api(manager.cookie, "POST", `/api/erp/approvals/${concurrent.data.id}`, { action: "approve", comment: "동시 A" }),
  api(manager.cookie, "POST", `/api/erp/approvals/${concurrent.data.id}`, { action: "approve", comment: "동시 B" }),
]);
const raceActions = await pool.query(`SELECT COUNT(*)::int AS count FROM "ApprovalAction" WHERE "documentId" = $1`, [concurrent.data.id]);
const raceWins = [raceA, raceB].filter((row) => row.status === 200).length;
check("concurrent approve writes one history row", raceWins === 1 && raceActions.rows[0].count === 1, `${raceA.status}/${raceB.status} actions ${raceActions.rows[0].count}`);

const finalLeave = await api(owner.cookie, "POST", `/api/erp/approvals/${firstLeave.data.id}`, { action: "approve", comment: "최종" });
const leaveRow = await pool.query(`SELECT "status", "values", "title" FROM "ApprovalDocument" WHERE "id" = $1`, [firstLeave.data.id]);
check(
  "leave approval stores the result only",
  finalLeave.status === 200 && leaveRow.rows[0].status === "APPROVED" && leaveRow.rows[0].values._weekdays === "3" && leaveRow.rows[0].title === "12/21–12/23 연차",
  `${finalLeave.status} ${leaveRow.rows[0]?.status} ${leaveRow.rows[0]?.title}`,
);

const reject = await api(manager.cookie, "POST", `/api/erp/approvals/${rejected.data.id}`, { action: "reject", comment: "보류" });
const rejectAgain = await api(owner.cookie, "POST", `/api/erp/approvals/${rejected.data.id}`, { action: "approve", comment: "지난 단계" });
const rejectRow = await pool.query(`SELECT "status" FROM "ApprovalDocument" WHERE "id" = $1`, [rejected.data.id]);
check("reject ends the document", reject.status === 200 && rejectAgain.status === 409 && rejectRow.rows[0].status === "REJECTED", rejectAgain.data?.message);

const resignOne = await api(manager.cookie, "POST", `/api/erp/approvals/${approvedResign.data.id}`, { action: "approve", comment: "접수" });
const resignTwo = await api(owner.cookie, "POST", `/api/erp/approvals/${approvedResign.data.id}`, { action: "approve", comment: "문서만 승인" });
const afterStaff = await pool.query(`SELECT "updatedAt", "active" FROM "Staff" WHERE "id" = $1`, [staff["approval-employee"].id]);
check(
  "resignation approval does not change the account",
  resignOne.status === 200 && resignTwo.status === 200 && afterStaff.rows[0].active === true && String(afterStaff.rows[0].updatedAt) === String(beforeStamp.rows[0].updatedAt),
  `active ${afterStaff.rows[0].active}`,
);

const withdraw = await api(employee.cookie, "POST", `/api/erp/approvals/${pulled.data.id}`, { action: "withdraw", comment: "다시 작성" });
const withdrawAgain = await api(employee.cookie, "POST", `/api/erp/approvals/${pulled.data.id}`, { action: "withdraw" });
const withdrawRow = await pool.query(`SELECT "status" FROM "ApprovalDocument" WHERE "id" = $1`, [pulled.data.id]);
check("author can withdraw before the first decision", withdraw.status === 200 && withdrawAgain.status === 409 && withdrawRow.rows[0].status === "WITHDRAWN", withdraw.data?.message);

const handoffEarly = await api(manager.cookie, "POST", `/api/erp/approvals/${handed.data.id}`, { action: "approve", comment: "권한만으로" });
const handoffHidden = await api(manager.cookie, "GET", `/api/erp/approvals/${handed.data.id}`);
const handoffOne = await api(outsider.cookie, "POST", `/api/erp/approvals/${handed.data.id}`, { action: "approve", comment: "인수 확인" });
const handoffLate = await api(employee.cookie, "POST", `/api/erp/approvals/${handed.data.id}`, { action: "withdraw", comment: "늦음" });
const handoffTwo = await api(owner.cookie, "POST", `/api/erp/approvals/${handed.data.id}`, { action: "approve", comment: "문서만 승인" });
const handoffStaff = await pool.query(`SELECT "active" FROM "Staff" WHERE "id" = $1`, [staff["approval-employee"].id]);
check("named step ignores a different role", handoffEarly.status === 404 && handoffHidden.status === 404, `${handoffEarly.status}/${handoffHidden.status}`);
check(
  "handoff approval does not move work or close the account",
  handoffOne.status === 200 && handoffLate.status === 409 && handoffTwo.status === 200 && handoffStaff.rows[0].active === true,
  handoffLate.data?.message,
);

const moved = await api(manager.cookie, "POST", `/api/erp/approvals/${lateWithdraw.data.id}`, { action: "approve", comment: "먼저 처리" });
const tooLate = await api(employee.cookie, "POST", `/api/erp/approvals/${lateWithdraw.data.id}`, { action: "withdraw", comment: "회수" });
check("withdraw fails after the first decision", moved.status === 200 && tooLate.status === 409, tooLate.data?.message);

const list = await api(employee.cookie, "GET", `/api/erp/approvals?year=${year}&month=${month}&day=&form=resign`);
const listDay = await api(employee.cookie, "GET", `/api/erp/approvals?year=${year}&month=${month}&day=${day === 1 ? 2 : 1}&form=resign`);
const listText = JSON.stringify(list.data);
check(
  "form filter excludes other forms",
  list.status === 200 && listText.includes(rejected.data.number) && listText.includes("사직서") && !listText.includes(firstLeave.data.number) && listDay.data.documents.length === 0,
  list.data?.message,
);
const employeePage = await page(employee.cookie, "/erp/approvals");
const ownerPage = await page(owner.cookie, "/erp/approvals");
const employeeForms = await page(employee.cookie, "/erp/approvals/forms");
const listPage = await page(employee.cookie, `/erp/approvals/list?year=${year}&month=${month}&day=`);
check("employee compose has no form admin link", employeePage.status === 200 && !employeePage.text.includes('href="/erp/approvals/forms"'));
check("owner compose links to form admin", ownerPage.status === 200 && ownerPage.text.includes('href="/erp/approvals/forms"'));
check("employee form admin is closed", employeeForms.status === 404, String(employeeForms.status));
check(
  "list shows the document columns",
  listPage.status === 200 && ["문서번호", "양식", "제목", "상신자", "현재 단계", "상태", pending.data.number, "진행중"].every((text) => listPage.text.includes(text)),
);

const pendingDetail = await page(employee.cookie, `/erp/approvals/list/${pending.data.id}`);
const ownerPending = await page(owner.cookie, `/erp/approvals/list/${pending.data.id}`);
const managerPending = await page(manager.cookie, `/erp/approvals/list/${pending.data.id}`);
check("submitter sees withdraw and disabled approval", pendingDetail.status === 200 && pendingDetail.text.includes(">회수<") && pendingDetail.text.includes("disabled"));
check("later approver does not see withdraw", ownerPending.status === 200 && !ownerPending.text.includes(">회수<") && ownerPending.text.includes("disabled"));
check("current approver can use the buttons", managerPending.status === 200 && !managerPending.text.includes(">승인</button>") === false && managerPending.text.includes(">승인<"));

let browserOk = false;
try {
  const { pathToFileURL } = await import("node:url");
  const spec = process.env.QA_PLAYWRIGHT;
  if (!spec) throw new Error("QA_PLAYWRIGHT is required");
  const loaded = await import(spec.startsWith("file:") ? spec : pathToFileURL(spec).href);
  const { chromium } = loaded.chromium ? loaded : loaded.default;
  let browser;
  let channel = "";
  for (const name of ["chrome", "msedge"]) {
    try {
      browser = await chromium.launch({ channel: name, headless: true });
      channel = name;
      break;
    } catch {}
  }
  if (!browser) throw new Error("chrome or edge was not available");
  async function open(cookie, path, width) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const [pair] = cookie.split("; ");
    const split = pair.indexOf("=");
    await context.addCookies([{ name: pair.slice(0, split), value: pair.slice(split + 1), url: base }]);
    const tab = await context.newPage();
    const response = await tab.goto(`${base}${path}`, { waitUntil: "load", timeout: 60000 });
    return { context, tab, status: response?.status() ?? 0 };
  }
  const narrow = await open(employee.cookie, "/erp/approvals", 768);
  const submitButton = narrow.tab.getByRole("button", { name: "상신" });
  const menuButton = narrow.tab.getByRole("button", { name: "메뉴", exact: true });
  const drawerLink = narrow.tab.getByRole("link", { name: "결재 리스트" });
  let opened = false;
  for (let attempt = 0; attempt < 6 && !opened; attempt += 1) {
    await menuButton.click();
    opened = (await drawerLink.count()) > 0 && await drawerLink.first().isVisible();
    if (!opened) await narrow.tab.waitForTimeout(300);
  }
  check(
    "narrow compose shows submit and menu",
    narrow.status === 200 && await submitButton.isVisible() && await menuButton.isVisible() && await drawerLink.first().isVisible() && await narrow.tab.getByRole("link", { name: "양식 관리" }).count() === 0,
  );
  void channel;
  await narrow.context.close();

  const wide = await open(owner.cookie, "/erp/approvals", 1280);
  check(
    "owner wide screen shows form admin in the page",
    wide.status === 200 && await wide.tab.getByRole("link", { name: "양식 관리" }).isVisible() && await wide.tab.getByRole("button", { name: "메뉴", exact: true }).isHidden(),
  );
  await wide.tab.getByRole("link", { name: "양식 관리" }).click();
  await wide.tab.waitForURL("**/erp/approvals/forms");
  const formText = await wide.tab.locator("body").innerText();
  check("owner form screen lists the three forms", ["휴가신청서", "사직서", "업무 인수인계서", "양식 저장"].every((text) => formText.includes(text)));
  await wide.context.close();

  const listTab = await open(employee.cookie, `/erp/approvals/list?year=${year}&month=${month}&day=`, 390);
  await listTab.tab.getByRole("link", { name: pending.data.number }).click();
  await listTab.tab.waitForURL(`**/erp/approvals/list/${pending.data.id}`);
  const approve = listTab.tab.getByRole("button", { name: "승인" });
  const withdrawButton = listTab.tab.getByRole("button", { name: "회수" });
  const box = await approve.boundingBox();
  check(
    "employee detail buttons differ and fit a narrow screen",
    await approve.isDisabled() && await withdrawButton.isEnabled() && box !== null && box.width > 0 && box.x >= 0 && box.x + box.width <= 390,
  );
  await listTab.context.close();

  const ownerDetail = await open(owner.cookie, `/erp/approvals/list/${pending.data.id}`, 768);
  const ownerApprove = ownerDetail.tab.getByRole("button", { name: "승인" });
  check(
    "owner cannot act before the current step",
    await ownerApprove.isDisabled() && await ownerDetail.tab.getByRole("button", { name: "회수" }).count() === 0,
  );
  await ownerDetail.context.close();

  const acted = await open(employee.cookie, `/erp/approvals/list/${lateWithdraw.data.id}`, 768);
  check("withdraw is closed after the first decision", await acted.tab.getByRole("button", { name: "회수" }).isDisabled());
  await acted.context.close();

  const current = await open(owner.cookie, `/erp/approvals/list/${lateWithdraw.data.id}`, 768);
  check("next approver sees an enabled approval button", await current.tab.getByRole("button", { name: "승인" }).isEnabled());
  await current.context.close();
  await browser.close();
  browserOk = true;
} catch (error) {
  check("browser", false, error instanceof Error ? error.message : "browser failed");
}
check("browser completed", browserOk);

await pool.end();
if (failures.length) {
  console.log(`APPROVAL_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("APPROVAL_OK");
