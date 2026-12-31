export type ValueUp = {
  leave?: Record<string, "paid" | "unpaid">;
  agreedExit?: string;
  full: boolean;
  clockDot: boolean;
  entries: Record<
    string,
    { minutes: number; noBreak: boolean; exact: boolean }
  >;
};
export function emptyEntry(): ValueUp {
  return { full: false, clockDot: true, entries: {} };
}
export function parseDuration(raw: string, clockDot = true) {
  if (/^\s*\d{1,2}\s*분\s*$/.test(raw)) {
    const n = parseInt(raw);
    return n < 60 ? n : null;
  }
  const text = raw
    .trim()
    .replace(/\s/g, "")
    .replace(/시간|시/, ":")
    .replace(/분$/, "")
    .replace(/:$/, ":00");
  if (!text) return 0;
  let minutes: number;
  if (
    /^\d{1,2}:\d{1,2}(:\d\d)?$/.test(text) ||
    (clockDot && /^\d{1,2}\.\d{2}$/.test(text))
  ) {
    const [h, m, s = 0] = text.split(/[:.]/).map(Number);
    if (m >= 60 || s >= 60 || (h === 24 && s > 0)) return null;
    minutes = h * 60 + m;
  } else if (/^\d{1,2}(\.\d{1,4})?$/.test(text)) {
    const hours = Number(text);
    if (hours > 24) return null;
    minutes = Math.floor(hours * 60 + 1e-7);
  } else return null;
  return minutes <= 1440 ? minutes : null;
}
export function clock(minutes: number) {
  return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
}
export function paid(entry: ValueUp["entries"][string], full: boolean) {
  const rest = full && !entry.noBreak ? Math.min(60, entry.minutes) : 0;
  const net = entry.minutes - rest;
  const hours = entry.exact
    ? Math.round((net / 60) * 100) / 100
    : Math.floor((net + 30) / 60);
  return { rest, net, hours, loss: Math.max(0, Math.round(net - hours * 60)) };
}
export function applyEntries(old: Record<string, number>, v: ValueUp) {
  const next = { ...old };
  for (const [k, row] of Object.entries(v.entries)) {
    const h = paid(row, v.full && !v.leave?.[k]).hours;
    if (h > 0) next[k] = h;
    else delete next[k];
  }
  for (const [date, kind] of Object.entries(v.leave ?? {})) {
    if (kind === "unpaid") delete next[date];
  }
  return next;
}
export function readEntry(x: unknown, y: number, m: number): ValueUp | null {
  if (!x || typeof x !== "object") return null;
  const v = x as ValueUp;
  if (
    typeof v.full !== "boolean" ||
    typeof v.clockDot !== "boolean" ||
    !v.entries ||
    typeof v.entries !== "object" ||
    Array.isArray(v.entries)
  )
    return null;
  const prefix = y + "-" + String(m).padStart(2, "0") + "-";
  const validDate = (date: string) =>
    typeof date === "string" && date.startsWith(prefix) &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) && Number(date.slice(-2)) >= 1 &&
    Number(date.slice(-2)) <= new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (v.agreedExit !== undefined && !validDate(v.agreedExit)) return null;
  if (v.leave !== undefined) {
    if (!v.leave || typeof v.leave !== "object" || Array.isArray(v.leave)) return null;
    for (const [date, kind] of Object.entries(v.leave)) {
      if (!validDate(date) || (kind !== "paid" && kind !== "unpaid")) return null;
      if (kind === "unpaid" && v.entries[date]) return null;
    }
  }
  for (const [date, r] of Object.entries(v.entries)) {
    if (
      !date.startsWith(prefix) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number(date.slice(-2)) < 1 ||
      Number(date.slice(-2)) > new Date(Date.UTC(y, m, 0)).getUTCDate() ||
      !r ||
      !Number.isInteger(r.minutes) ||
      r.minutes < 1 ||
      r.minutes > 1440 ||
      typeof r.noBreak !== "boolean" ||
      typeof r.exact !== "boolean"
    )
      return null;
  }
  return v;
}
