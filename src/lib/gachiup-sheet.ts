import * as sheetNamespace from "xlsx-ce/dist/xlsx.full.min.js";
import { MAX_COLS, MAX_SHEETS, SHEET_ROWS, clipCell, type SheetGrid } from "./gachiup-preview.ts";

type Cell = { w?: unknown; v?: unknown };
type Sheet = Record<string, unknown> & { "!ref"?: string };
type Reader = {
  read: (data: Uint8Array, opts: Record<string, unknown>) => { SheetNames?: unknown; Sheets?: Record<string, Sheet> };
  utils: {
    decode_range: (ref: string) => { s: { r: number; c: number }; e: { r: number; c: number } };
    encode_cell: (cell: { r: number; c: number }) => string;
  };
};

const loaded = sheetNamespace as Reader & { default?: Reader };
const XLSX: Reader = loaded.default ?? loaded;

function plainCell(cell: unknown) {
  if (!cell || typeof cell !== "object") return "";
  const record = cell as Cell;
  if (typeof record.w === "string") return clipCell(record.w);
  if (typeof record.v === "string" || typeof record.v === "number" || typeof record.v === "boolean") return clipCell(String(record.v));
  return "";
}

function grid(sheet: Sheet | undefined, name: string): SheetGrid {
  const empty = { name, rows: [] as string[][], truncatedRows: false, truncatedCols: false };
  if (!sheet || typeof sheet["!ref"] !== "string" || !sheet["!ref"]) return empty;
  let range: { s: { r: number; c: number }; e: { r: number; c: number } };
  try {
    range = XLSX.utils.decode_range(sheet["!ref"]);
  } catch {
    return empty;
  }
  const truncatedRows = range.e.r >= SHEET_ROWS;
  const truncatedCols = range.e.c >= MAX_COLS;
  const lastRow = Math.min(range.e.r, SHEET_ROWS - 1);
  const lastCol = Math.min(Math.max(range.e.c, range.s.c), MAX_COLS - 1);
  const rows: string[][] = [];
  for (let r = 0; r <= lastRow; r += 1) {
    const row: string[] = [];
    for (let c = 0; c <= lastCol; c += 1) {
      row.push(plainCell(sheet[XLSX.utils.encode_cell({ r, c })]));
    }
    rows.push(row);
  }
  return { name, rows, truncatedRows, truncatedCols };
}

export function readWorkbook(data: Uint8Array) {
  let book: { SheetNames?: unknown; Sheets?: Record<string, Sheet> };
  try {
    book = XLSX.read(data, {
      type: "array",
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      cellDates: false,
      bookVBA: false,
      sheetRows: SHEET_ROWS + 1,
      dense: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/password|encrypted/i.test(message)) throw new Error("암호가 있는 파일은 열 수 없습니다.");
    throw new Error("엑셀 파일로 읽지 못했습니다. .xlsx 파일인지 확인해 주세요.");
  }
  const names = Array.isArray(book.SheetNames) ? book.SheetNames.filter((name): name is string => typeof name === "string") : [];
  if (names.length === 0) throw new Error("시트가 없는 파일입니다.");
  return {
    sheets: names.slice(0, MAX_SHEETS).map((name) => grid(book.Sheets?.[name], name)),
    omittedSheets: Math.max(0, names.length - MAX_SHEETS),
  };
}
