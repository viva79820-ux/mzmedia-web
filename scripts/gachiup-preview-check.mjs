import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import XLSX from "xlsx-ce/dist/xlsx.full.min.js";

const legacy = JSON.parse(readFileSync(new URL("../node_modules/xlsx/package.json", import.meta.url), "utf8"));
const pinned = JSON.parse(readFileSync(new URL("../node_modules/xlsx-ce/package.json", import.meta.url), "utf8"));
assert.equal(legacy.version, "0.18.5");
assert.equal(pinned.version, "0.20.3");
assert.equal(XLSX.version, "0.20.3");

const { analyze, rejectBytes, rejectFile, cellKind } = await import("../src/lib/gachiup-preview.ts");
const { readWorkbook } = await import("../src/lib/gachiup-sheet.ts");

assert.equal(cellKind("2026-12-01"), "date");
assert.equal(cellKind("09:00"), "time");
assert.equal(cellKind("8"), "number");
assert.equal(cellKind("김가짜"), "text");
assert.equal(rejectFile("notes.csv", 10), ".xlsx 파일만 미리볼 수 있습니다.");
assert.match(rejectFile("big.xlsx", 5 * 1024 * 1024 + 1), /5MB/);
assert.equal(rejectBytes(new Uint8Array([1, 2, 3, 4])), "엑셀 파일로 읽지 못했습니다. .xlsx 파일인지 확인해 주세요.");

const guide = ["샘플 안내"];
const head = ["이름", "날짜", "출근", "퇴근", "휴게", "근무", "메모"];
const rows = [
  guide,
  head,
  ["김가짜", "2026-12-01", "09:00", "18:00", "1:00", "8:00", "정상"],
  ["김가짜", "2026-12-01", "09:00", "18:00", "1:00", "8", "중복"],
  ["이가짜", "2026-12-02", "", "18:00", "1:00", "8:00", "빈 출근"],
  ["박가짜", "12월2일", "09:00", "18:00", "60", "8:00", "다른 형식"],
  ["", "", "", "", "", "", ""],
];
const mapping = { employee: 0, workDate: 1, clockIn: 2, clockOut: 3, breakTime: 4, workHours: 5 };
const report = analyze(rows, 1, mapping);
assert.equal(report.preview.length, 4);
assert.deepEqual(report.preview.map((row) => row.row), [3, 4, 5, 6]);
assert.equal(report.lines.some((line) => line.startsWith("연결하지 않은")), false);
assert.match(report.lines.find((line) => line.startsWith("출근 빈 칸")), /5행/);
assert.match(report.lines.find((line) => line.startsWith("근무일 형식 혼합")), /6행/);
assert.match(report.lines.find((line) => line.startsWith("휴게 형식 혼합")), /6행/);
assert.match(report.lines.find((line) => line.startsWith("근무시간 형식 혼합")), /4행/);
assert.match(report.lines.find((line) => line.startsWith("중복 후보")), /3행, 4행/);
assert.equal(report.preview[0].messages.some((message) => message.includes("근무시간")), false);
assert.ok(report.preview[1].messages.some((message) => message.includes("근무시간")));
assert.ok(report.preview[2].messages.some((message) => message.includes("출근")));
assert.equal(report.lines.join("\n").includes("휴게를 빼"), false);

const same = analyze(rows, 1, { ...mapping, clockOut: 2 });
assert.match(same.lines.join("\n"), /출근과 퇴근이 같은 C열/);
const unmapped = analyze(rows, 1, { employee: 0 });
assert.match(unmapped.lines.join("\n"), /연결하지 않은 항목: 근무일, 출근, 퇴근, 휴게, 근무시간/);
assert.match(unmapped.lines.join("\n"), /빈 칸, 형식 혼합, 중복 후보는 보이지 않습니다/);
assert.equal(analyze([["이름"], ["김가짜"]], 0, { employee: 0 }).lines.some((line) => line.startsWith("중복 후보")), false);

const sheet = XLSX.utils.aoa_to_sheet([
  guide,
  head,
  ["김가짜", "2026-12-01", "09:00", "18:00", "1:00", { t: "n", f: "1+1", v: 2 }, { v: "안내", l: { Target: "https://evil.example/phish" } }],
]);
const other = XLSX.utils.aoa_to_sheet([["구분", "값"], ["샘플", 1]]);
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, "출퇴근");
XLSX.utils.book_append_sheet(book, other, "다른표");
const bytes = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }));
const loaded = readWorkbook(bytes);
assert.deepEqual(loaded.sheets.map((item) => item.name), ["출퇴근", "다른표"]);
const flat = JSON.stringify(loaded.sheets);
assert.equal(flat.includes("evil.example"), false);
assert.equal(flat.includes("1+1"), false);
assert.equal(flat.includes("=1+1"), false);
assert.match(flat, /안내/);
const formulaCell = loaded.sheets[0].rows[2][5];
assert.ok(formulaCell === "2" || formulaCell === "", formulaCell);
assert.equal(loaded.sheets[1].rows[1][0], "샘플");

const bad = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);
assert.throws(() => readWorkbook(bad), /엑셀 파일로 읽지 못했습니다/);

const longRows = [["이름", "날짜"]];
for (let i = 0; i < 330; i += 1) longRows.push([`사람${i}`, "2026-12-01"]);
const longSheet = XLSX.utils.aoa_to_sheet(longRows);
const longBook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(longBook, longSheet, "긴표");
const longLoaded = readWorkbook(new Uint8Array(XLSX.write(longBook, { type: "array", bookType: "xlsx" })));
assert.equal(longLoaded.sheets[0].truncatedRows, true);
assert.equal(longLoaded.sheets[0].rows.length, 320);

const wide = [Array.from({ length: 40 }, (_, index) => `열${index}`)];
const wideSheet = XLSX.utils.aoa_to_sheet(wide);
const wideBook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wideBook, wideSheet, "넓은표");
const wideLoaded = readWorkbook(new Uint8Array(XLSX.write(wideBook, { type: "array", bookType: "xlsx" })));
assert.equal(wideLoaded.sheets[0].truncatedCols, true);
assert.equal(wideLoaded.sheets[0].rows[0].length, 32);

const offline = readFileSync(new URL("../src/lib/offline-students.ts", import.meta.url), "utf8");
assert.match(offline, /from "xlsx"/);
assert.equal(offline.includes("xlsx-ce"), false);

console.log("GACHIUP_PREVIEW_OK");
