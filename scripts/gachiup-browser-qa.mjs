import { randomBytes } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import pg from "pg";
import XLSX from "xlsx-ce/dist/xlsx.full.min.js";

const playwrightPath = process.env.QA_PLAYWRIGHT;
const base = process.env.QA_BASE;
const databaseUrl = process.env.DATABASE_URL;
if (!playwrightPath || !base || !databaseUrl) throw new Error("QA_PLAYWRIGHT, QA_BASE, and DATABASE_URL are required");
if (new URL(base).hostname !== "127.0.0.1" || new URL(databaseUrl).hostname !== "127.0.0.1") {
  throw new Error("This check runs only against loopback.");
}

const { chromium } = await import(pathToFileURL(playwrightPath).href);
const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
const origin = new URL(base).origin;
const password = "qa-pass-gachiup";
const failures = [];
const dir = await mkdtemp(path.join(tmpdir(), "gachiup-qa-"));

function check(name, ok, detail = "") {
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ""}`);
  console.log(`${ok ? "ok" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function cuid() {
  return `c${randomBytes(12).toString("hex")}`;
}

const sheet = XLSX.utils.aoa_to_sheet([
  ["샘플 안내"],
  ["이름", "날짜", "출근", "퇴근", "휴게", "근무", "메모"],
  ["김가짜", "2026-12-01", "09:00", "18:00", "1:00", "8:00", { v: "안내", l: { Target: "https://evil.example/phish" } }],
  ["김가짜", "2026-12-01", "09:00", "18:00", "1:00", "8", { t: "n", f: "1+1", v: 2 }],
  ["이가짜", "2026-12-02", "", "18:00", "1:00", "8:00", "빈 출근"],
  ["박가짜", "12월2일", "09:00", "18:00", "60", "8:00", "다른 형식"],
]);
const other = XLSX.utils.aoa_to_sheet([["구분", "값"], ["샘플", 1]]);
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, "출퇴근");
XLSX.utils.book_append_sheet(book, other, "다른표");
const samplePath = path.join(dir, "sample.xlsx");
await writeFile(samplePath, Buffer.from(XLSX.write(book, { type: "array", bookType: "xlsx" })));
await writeFile(path.join(dir, "bad.xlsx"), Buffer.from("this is not a workbook"));
await writeFile(path.join(dir, "empty.xlsx"), Buffer.alloc(0));
await writeFile(path.join(dir, "notes.csv"), Buffer.from("a,b\n1,2\n"));

await pool.query(`DELETE FROM "Staff" WHERE "username" LIKE 'gachi-%'`);
const passwordHash = await bcrypt.hash(password, 4);
const people = [
  ["gachi-owner", "검수대표", "SUPER_ADMIN", true],
  ["gachi-manager", "검수관리", "MANAGER", true],
  ["gachi-employee", "검수사원", "EMPLOYEE", true],
  ["gachi-freelancer", "검수외주", "FREELANCER", true],
  ["gachi-accounting", "검수회계", "ACCOUNTING", true],
  ["gachi-inactive", "비활성대표", "SUPER_ADMIN", false],
];
for (const [username, name, role, active] of people) {
  await pool.query(
    `INSERT INTO "Staff" ("id", "username", "passwordHash", "name", "role", "active", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"StaffRole", $6, NOW())`,
    [cuid(), username, passwordHash, name, role, active],
  );
}

async function cookieFor(username) {
  const response = await fetch(`${base}/api/os/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username, password }),
  });
  const set = response.headers.getSetCookie?.() ?? [];
  const raw = set.find((row) => row.startsWith("mz_staff="));
  if (!response.ok || !raw) throw new Error(`no cookie for ${username}`);
  return raw.split(";")[0].slice("mz_staff=".length);
}

async function tableWrites() {
  const result = await pool.query(
    `SELECT COALESCE(sum(n_tup_ins), 0)::text AS ins,
            COALESCE(sum(n_tup_upd), 0)::text AS upd,
            COALESCE(sum(n_tup_del), 0)::text AS del
     FROM pg_stat_user_tables`,
  );
  return result.rows[0];
}

const inactive = await fetch(`${base}/api/os/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json", origin },
  body: JSON.stringify({ username: "gachi-inactive", password }),
});
check("inactive owner cannot log in", inactive.status === 401);

for (const username of ["gachi-manager", "gachi-employee", "gachi-freelancer", "gachi-accounting"]) {
  const response = await fetch(`${base}/erp/gachiup`, {
    headers: { cookie: `mz_staff=${await cookieFor(username)}` },
    redirect: "manual",
  });
  const body = await response.text();
  check(`${username} direct address is rejected`, response.status === 404 && body.includes("페이지를 찾을 수 없습니다."), String(response.status));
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

async function overflow(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const extra = root.scrollWidth - root.clientWidth;
    if (extra <= 0) return "0";
    const viewport = root.clientWidth;
    const clipped = (el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowX;
        if (overflow === "auto" || overflow === "scroll" || overflow === "hidden") return true;
      }
      return false;
    };
    const names = [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > viewport + 1 && !clipped(el))
      .slice(0, 4)
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return `${el.tagName}.${String(el.className).slice(0, 40)} right=${Math.round(rect.right)}`;
      });
    return `${extra} ${names.join(" | ") || "no unclipped box"}`;
  });
}

async function mapSample(page) {
  await page.getByRole("combobox", { name: "헤더 행" }).selectOption({ index: 1 });
  await page.getByRole("combobox", { name: "직원" }).selectOption({ label: "A · 이름" });
  await page.getByRole("combobox", { name: "근무일" }).selectOption({ label: "B · 날짜" });
  await page.getByRole("combobox", { name: "출근" }).selectOption({ label: "C · 출근" });
  await page.getByRole("combobox", { name: "퇴근" }).selectOption({ label: "D · 퇴근" });
  await page.getByRole("combobox", { name: "휴게" }).selectOption({ label: "E · 휴게" });
  await page.getByRole("combobox", { name: "근무시간" }).selectOption({ label: "F · 근무" });
}

const desktop = await openAs("gachi-owner", 1440);
const requests = [];
desktop.page.on("request", (request) => {
  requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" });
});
await desktop.page.goto(`${base}/erp/gachiup`, { waitUntil: "networkidle" });
const opened = await desktop.page.locator("body").innerText();
check("owner page explains the preview", opened.includes("가치업 엑셀 미리보기") && opened.includes("서버로 보내지 않고") && opened.includes("현재 회사 파일에서 확인"));
check("owner menu includes the preview", await desktop.page.getByRole("link", { name: "가치업 엑셀" }).count() === 1);
check("desktop overflow before a file", (await overflow(desktop.page)) === "0");

await pool.query("SELECT pg_stat_reset()");
const before = await tableWrites();
requests.length = 0;
const fileAlert = desktop.page.locator("p[role=alert]");
await desktop.page.locator("input[type=file]").setInputFiles(path.join(dir, "bad.xlsx"));
await fileAlert.waitFor();
check("bad file shows a readable error", (await fileAlert.innerText()).includes("엑셀 파일로 읽지 못했습니다"));
await desktop.page.locator("input[type=file]").setInputFiles(path.join(dir, "notes.csv"));
check("non xlsx is rejected", (await fileAlert.innerText()).includes(".xlsx 파일만"));
await desktop.page.locator("input[type=file]").setInputFiles(path.join(dir, "empty.xlsx"));
check("empty file is rejected", (await fileAlert.innerText()).includes("빈 파일"));

await desktop.page.locator("input[type=file]").setInputFiles(samplePath);
await desktop.page.getByRole("combobox", { name: "시트" }).waitFor();
const focused = await desktop.page.evaluate(() => document.activeElement?.labels?.[0]?.textContent?.includes("시트") ?? false);
check("sheet select receives focus", focused);
await desktop.page.locator("input[type=file]").focus();
const tabLabels = [];
for (let i = 0; i < 8; i += 1) {
  await desktop.page.keyboard.press("Tab");
  tabLabels.push(await desktop.page.evaluate(() => (document.activeElement?.labels?.[0]?.innerText ?? "").replace(/\s+/g, " ").trim()));
}
check(
  "tab order reaches sheet, header, and column selects",
  tabLabels[0].includes("시트") && tabLabels[1].includes("헤더") && tabLabels[2].includes("직원") && tabLabels[7].includes("근무시간"),
  tabLabels.join(" | "),
);
await desktop.page.getByRole("combobox", { name: "헤더 행" }).focus();
await desktop.page.keyboard.press("ArrowDown");
await desktop.page.getByRole("combobox", { name: "직원" }).locator("option", { hasText: "이름" }).waitFor({ state: "attached" });
const headerValue = await desktop.page.getByRole("combobox", { name: "헤더 행" }).inputValue();
const employeeOptions = await desktop.page.getByRole("combobox", { name: "직원" }).locator("option").allInnerTexts();
check("keyboard changes the header row", headerValue === "1" && employeeOptions.some((option) => option.includes("이름")), `${headerValue} ${employeeOptions.join(",")}`);

await mapSample(desktop.page);
const reviewed = await desktop.page.locator("body").innerText();
check(
  "preview lists empty cells, mixed formats, and duplicate candidates",
  reviewed.includes("출근 빈 칸") && reviewed.includes("5행") && reviewed.includes("형식 혼합") && reviewed.includes("중복 후보") && reviewed.includes("3행, 4행"),
);
check("preview does not follow a link or show a formula", !reviewed.includes("evil.example") && !reviewed.includes("1+1") && reviewed.includes("안내"));
const withoutNotice = reviewed.replaceAll("휴게를 빼지 않습니다", "");
check("preview does not subtract break time", reviewed.includes("휴게를 빼지 않습니다") && !withoutNotice.includes("휴게를 빼"));
const linkCount = await desktop.page.locator("a[href*='evil.example']").count();
check("no hyperlink is rendered", linkCount === 0);
await desktop.page.getByRole("combobox", { name: "시트" }).selectOption({ label: "다른표" });
const otherText = await desktop.page.locator("body").innerText();
check("second sheet can be selected", otherText.includes("샘플") && otherText.includes("연결하지 않은 항목"));
await desktop.page.getByRole("combobox", { name: "시트" }).selectOption({ label: "출퇴근" });
const desktopOverflow = await overflow(desktop.page);
check("desktop overflow with the table", desktopOverflow === "0", desktopOverflow === "0" ? "" : desktopOverflow);
const after = await tableWrites();
const uploaded = requests.filter((request) => request.method !== "GET" && request.method !== "HEAD");
const leaked = requests.filter((request) => request.url.includes("김가짜") || request.body.includes("김가짜") || request.body.includes("evil.example"));
check("reading the file sends no upload", uploaded.length === 0 && leaked.length === 0, uploaded.map((request) => request.method).join(","));
check("reading the file does not write the database", before.ins === after.ins && before.upd === after.upd && before.del === after.del, `${before.ins}/${before.upd}/${before.del} -> ${after.ins}/${after.upd}/${after.del}`);

const manager = await openAs("gachi-manager", 1440);
await manager.page.goto(`${base}/erp/calendar`, { waitUntil: "networkidle" });
check("manager menu hides the preview", await manager.page.getByRole("link", { name: "가치업 엑셀" }).count() === 0);
const denied = await manager.page.goto(`${base}/erp/gachiup`, { waitUntil: "networkidle" });
check("manager direct address is rejected in the browser", denied?.status() === 404 && (await manager.page.locator("body").innerText()).includes("페이지를 찾을 수 없습니다."));

const mobile = await openAs("gachi-owner", 390);
await mobile.page.goto(`${base}/erp/gachiup`, { waitUntil: "domcontentloaded" });
await mobile.page.locator("input[type=file]").setInputFiles(samplePath);
await mobile.page.getByRole("combobox", { name: "시트" }).waitFor();
await mapSample(mobile.page);
const mobileText = await mobile.page.locator("body").innerText();
check("mobile preview shows the same issues", mobileText.includes("중복 후보") && mobileText.includes("출근 빈 칸") && mobileText.includes("현재 회사 파일에서 확인"));
const mobileOverflow = await overflow(mobile.page);
check("mobile overflow", mobileOverflow === "0", mobileOverflow === "0" ? "" : mobileOverflow);
check("no page script errors", errors.length === 0, errors.join(" | "));

await browser.close();
await pool.query(`DELETE FROM "Staff" WHERE "username" LIKE 'gachi-%'`);
await pool.end();
await rm(dir, { recursive: true, force: true });

if (failures.length) {
  console.log(`GACHIUP_BROWSER_FAIL ${failures.length}`);
  process.exit(1);
}
console.log("GACHIUP_BROWSER_OK");
