export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_SHEETS = 20;
export const MAX_COLS = 32;
export const MAX_HEADER_ROW = 20;
export const SCAN_ROWS = 300;
export const PREVIEW_ROWS = 30;
// shortcut: read stops after this many sheet rows, raise it when a real Gachiup export needs a longer preview.
export const SHEET_ROWS = MAX_HEADER_ROW + SCAN_ROWS;
const MAX_CELL = 200;

export const FIELDS = [
  { key: "employee", label: "직원" },
  { key: "workDate", label: "근무일" },
  { key: "clockIn", label: "출근" },
  { key: "clockOut", label: "퇴근" },
  { key: "breakTime", label: "휴게" },
  { key: "workHours", label: "근무시간" },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export type SheetGrid = {
  name: string;
  rows: string[][];
  truncatedRows: boolean;
  truncatedCols: boolean;
};
export type Mapping = Partial<Record<FieldKey, number>>;
export type CellKind = "date" | "time" | "number" | "text";

export type PreviewRow = { row: number; cells: string[]; messages: string[] };
export type PreviewReport = {
  lines: string[];
  preview: PreviewRow[];
  dataRows: number;
  hiddenRows: number;
};

export function rejectFile(name: string, size: number) {
  if (!name.toLowerCase().endsWith(".xlsx")) return ".xlsx 파일만 미리볼 수 있습니다.";
  if (size <= 0) return "빈 파일입니다.";
  if (size > MAX_BYTES) return `파일이 ${MAX_BYTES / 1024 / 1024}MB보다 커서 미리보지 않습니다.`;
  return null;
}

export function rejectBytes(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return "엑셀 파일로 읽지 못했습니다. .xlsx 파일인지 확인해 주세요.";
  }
  return null;
}

export function columnLetter(index: number) {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export function cellKind(value: string): CellKind {
  const text = value.trim();
  if (
    /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(text) ||
    /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(text) ||
    /^\d{4}년\s*\d{1,2}월\s*\d{1,2}일$/.test(text)
  ) return "date";
  if (/^(오전|오후)\s*\d{1,2}:\d{2}(:\d{2})?$/.test(text) || /^\d{1,2}:\d{2}(:\d{2})?$/.test(text)) return "time";
  if (/^[+-]?\d+(\.\d+)?$/.test(text)) return "number";
  return "text";
}

export function clipCell(value: string) {
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
  return text.length > MAX_CELL ? `${text.slice(0, MAX_CELL)}…` : text;
}

export function headerChoices(rows: string[][]) {
  return rows.slice(0, MAX_HEADER_ROW).map((cells, index) => {
    const text = cells.map((cell) => cell.trim()).filter(Boolean).join(" · ");
    const clip = text.length > 48 ? `${text.slice(0, 48)}…` : text;
    return { index, label: clip ? `${index + 1}행 · ${clip}` : `${index + 1}행 · 빈 행` };
  });
}

export function columnChoices(header: string[]) {
  return header.map((cell, index) => {
    const name = cell.trim();
    return { index, label: name ? `${columnLetter(index)} · ${name}` : `${columnLetter(index)} · 헤더 없음` };
  });
}

function listRows(rows: number[]) {
  const shown = rows.slice(0, 12).map((row) => `${row}행`);
  const extra = rows.length - shown.length;
  return extra > 0 ? `${shown.join(", ")} 외 ${extra}행` : shown.join(", ");
}

function joined(names: string[]) {
  if (names.length < 2) return names[0] ?? "";
  if (names.length === 2) return `${names[0]}과 ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}과 ${names[names.length - 1]}`;
}

export function analyze(rows: string[][], headerIndex: number, mapping: Mapping): PreviewReport {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const data = rows.slice(Math.max(0, headerIndex) + 1).flatMap((cells, index) => {
    const padded = Array.from({ length: width }, (_, col) => cells[col] ?? "");
    if (!padded.some((cell) => cell.trim())) return [];
    return [{ row: headerIndex + index + 2, cells: padded }];
  });
  const lines: string[] = [];
  const flags = new Map<number, string[]>();
  const add = (row: number, message: string) => {
    const list = flags.get(row) ?? [];
    list.push(message);
    flags.set(row, list);
  };

  const chosen = FIELDS.flatMap((field) => {
    const column = mapping[field.key];
    return column == null || column < 0 || column >= width ? [] : [{ field, column }];
  });
  const unmapped = FIELDS.filter((field) => !chosen.some((item) => item.field.key === field.key)).map((field) => field.label);
  if (unmapped.length) lines.push(`연결하지 않은 항목: ${unmapped.join(", ")}.`);

  const byColumn = new Map<number, string[]>();
  for (const item of chosen) {
    const names = byColumn.get(item.column) ?? [];
    names.push(item.field.label);
    byColumn.set(item.column, names);
  }
  let columnClash = false;
  for (const [column, names] of byColumn) {
    if (names.length < 2) continue;
    columnClash = true;
    lines.push(`${joined(names)}이 같은 ${columnLetter(column)}열에 연결되어 있습니다.`);
  }

  for (const item of chosen) {
    const values = data.map((record) => ({ row: record.row, value: (record.cells[item.column] ?? "").trim() }));
    const emptyRows = values.filter((record) => !record.value).map((record) => record.row);
    if (emptyRows.length) {
      lines.push(`${item.field.label} 빈 칸: ${listRows(emptyRows)}.`);
      for (const row of emptyRows) add(row, `${item.field.label} 칸이 비어 있습니다.`);
    }
    const filled = values.filter((record) => record.value);
    const counts = new Map<CellKind, number>();
    for (const record of filled) counts.set(cellKind(record.value), (counts.get(cellKind(record.value)) ?? 0) + 1);
    if (counts.size < 2) continue;
    let top = 0;
    for (const count of counts.values()) top = Math.max(top, count);
    const leaders = [...counts.keys()].filter((kind) => counts.get(kind) === top);
    const mixed = leaders.length > 1 ? filled : filled.filter((record) => cellKind(record.value) !== leaders[0]);
    lines.push(`${item.field.label} 형식 혼합: ${listRows(mixed.map((record) => record.row))}.`);
    for (const record of mixed) add(record.row, `${item.field.label} 형식이 같은 열의 다른 칸과 다릅니다.`);
  }

  const employee = chosen.find((item) => item.field.key === "employee");
  const workDate = chosen.find((item) => item.field.key === "workDate");
  if (employee && workDate) {
    const groups = new Map<string, number[]>();
    for (const record of data) {
      const name = (record.cells[employee.column] ?? "").trim().replace(/\s+/g, " ").toLowerCase();
      const day = (record.cells[workDate.column] ?? "").trim();
      if (!name || !day) continue;
      const key = `${name}\n${day}`;
      groups.set(key, [...(groups.get(key) ?? []), record.row]);
    }
    const duplicates = [...groups.values()].filter((group) => group.length > 1).flat();
    if (duplicates.length) {
      lines.push(`중복 후보: ${listRows(duplicates)}. 같은 직원과 근무일이 두 번 이상입니다.`);
      for (const row of duplicates) add(row, "같은 직원·근무일 후보가 또 있습니다.");
    }
  }

  if (data.length === 0) lines.push("헤더 아래에 읽을 행이 없습니다.");
  else if (chosen.length > 0 && !columnClash && flags.size === 0) lines.push("고른 열에서 빈 칸, 형식 혼합, 중복 후보는 보이지 않습니다.");

  const preview = data.slice(0, PREVIEW_ROWS).map((record) => ({
    row: record.row,
    cells: record.cells,
    messages: flags.get(record.row) ?? [],
  }));
  return { lines, preview, dataRows: data.length, hiddenRows: Math.max(0, data.length - preview.length) };
}
