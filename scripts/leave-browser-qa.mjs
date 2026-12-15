import { pathToFileURL } from "node:url";

const playwrightPath = process.env.QA_PLAYWRIGHT;
if (!playwrightPath) throw new Error("QA_PLAYWRIGHT is required");
const { chromium } = await import(pathToFileURL(playwrightPath).href);

const base = process.env.QA_BASE ?? "http://127.0.0.1:3019";
const origin = new URL(base).origin;
const password = "qa-pass-leave";
const failures = [];

function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "ok" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function cookieFor(username) {
  const response = await fetch(`${base}/api/os/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username, password }),
  });
  const set = response.headers.getSetCookie?.() ?? [];
  const raw = set.find((row) => row.startsWith("mz_staff="));
  if (!raw) throw new Error(`no cookie for ${username}`);
  return raw.split(";")[0].slice("mz_staff=".length);
}

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];

async function openAs(username, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  await context.addCookies([{ name: "mz_staff", value: await cookieFor(username), url: origin }]);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${username}@${width}: ${error.message}`));
  return { context, page };
}

const employeeWide = await openAs("leave-employee", 1440);
await employeeWide.page.goto(`${base}/erp/calendar?month=2026-12&day=2026-12-16`, { waitUntil: "networkidle" });
await employeeWide.page.getByRole("button", { name: "휴가 신청 열기" }).click();
await employeeWide.page.getByRole("link", { name: "휴가신청" }).click();
await employeeWide.page.waitForURL(/\/erp\/approvals\?date=2026-12-16/);
const wideForm = await employeeWide.page.locator("input").evaluateAll((nodes) => nodes.map((node) => node.value));
check("desktop form keeps the selected day and the signed-in person", wideForm.includes("2026-12-16") && wideForm.includes("연차이하") && wideForm.includes("디자이너") && !wideForm.includes("검수관리"));
check("desktop approvals overflow", (await overflow(employeeWide.page)) === 0, String(await overflow(employeeWide.page)));

await employeeWide.page.goto(`${base}/erp/leave`, { waitUntil: "networkidle" });
const leaveText = await employeeWide.page.locator("body").innerText();
check("desktop leave shows own totals and history", leaveText.includes("발생") && leaveText.includes("사용") && leaveText.includes("7") && leaveText.includes("평일다섯검수") && leaveText.includes("입사일 기준 1개월당 1개가 생성됩니다.") && !leaveText.includes("잔여부족"));
const detail = employeeWide.page.locator("tr", { hasText: "평일다섯검수" }).getByRole("link", { name: "상세보기" });
check("detail link opens a new tab", (await detail.getAttribute("target")) === "_blank");
const [popup] = await Promise.all([
  employeeWide.page.waitForEvent("popup"),
  detail.click(),
]);
await popup.waitForLoadState("domcontentloaded");
await popup.waitForURL(/\/erp\/approvals\/list\//, { timeout: 15000 }).catch(() => undefined);
const popupText = await popup.locator("body").innerText().catch(() => "");
check(
  "new tab is the approval document and the leave page stays",
  popup.url().includes("/erp/approvals/list/") && employeeWide.page.url().includes("/erp/leave") && popupText.includes("평일다섯검수"),
  `${popup.url()} | ${employeeWide.page.url()} | ${popupText.slice(0, 180).replace(/\s+/g, " ")}`,
);
await popup.close();
await employeeWide.context.close();

const employeeNarrow = await openAs("leave-employee", 390);
await employeeNarrow.page.goto(`${base}/erp/calendar?month=2026-12&day=2026-12-16`, { waitUntil: "networkidle" });
const dialog = employeeNarrow.page.locator("dialog");
const dialogBox = await dialog.boundingBox();
check(
  "mobile calendar dialog fits",
  Boolean(dialogBox) && dialogBox.x >= -1 && dialogBox.x + dialogBox.width <= 391 && (await overflow(employeeNarrow.page)) === 0,
  JSON.stringify(dialogBox),
);
await employeeNarrow.page.getByRole("button", { name: "휴가 신청 열기" }).click();
const ask = employeeNarrow.page.getByRole("link", { name: "휴가신청" });
const askBox = await ask.boundingBox();
check("mobile leave button is on screen", Boolean(askBox) && askBox.x >= 0 && askBox.x + askBox.width <= 390, JSON.stringify(askBox));
await employeeNarrow.page.goto(`${base}/erp/leave`, { waitUntil: "networkidle" });
check("mobile leave page overflow", (await overflow(employeeNarrow.page)) === 0, String(await overflow(employeeNarrow.page)));
await employeeNarrow.context.close();

const owner = await openAs("leave-owner", 1440);
await owner.page.goto(`${base}/erp/calendar?month=2026-12&day=2026-12-16`, { waitUntil: "networkidle" });
check("owner calendar has no leave plus", (await owner.page.getByRole("button", { name: "휴가 신청 열기" }).count()) === 0);
check("owner still sees the approved leave mark", (await owner.page.locator("body").innerText()).includes("연차이하 · 휴가"));
check("leave menu is available", (await owner.page.getByRole("link", { name: "연차/휴가" }).count()) > 0);
await owner.page.goto(`${base}/erp/leave`, { waitUntil: "networkidle" });
const ownerLeave = await owner.page.locator("body").innerText();
check("owner leave page is their own", ownerLeave.includes("검수대표") && !ownerLeave.includes("평일다섯검수"));
await owner.context.close();

const short = await openAs("leave-short", 390);
await short.page.goto(`${base}/erp/approvals?date=2026-12-16`, { waitUntil: "networkidle" });
const shortText = await short.page.locator("body").innerText();
check("mobile shortage warning allows the screen to open", shortText.includes("부족해도 상신할 수 있습니다.") && (await overflow(short.page)) === 0);
await short.context.close();

await browser.close();
check("no page script errors", errors.length === 0, errors.join(" | "));
if (failures.length) {
  console.error(`LEAVE_BROWSER_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("LEAVE_BROWSER_OK");
