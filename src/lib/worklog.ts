export type WorkTagView = { id: string; name: string; color: string; active: boolean };

export type TagBundle = { workDate: string; tags: { id: string }[] };

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const COLOR = /^#[0-9A-Fa-f]{6}$/;

export function seoulToday(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function firstQuery(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function isStaffId(value: string | undefined): value is string {
  return !!value && /^[\w-]{1,128}$/.test(value);
}

export function isIsoDate(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function normalizeMonth(value: string | undefined, today: string) {
  const match = value?.match(MONTH);
  if (!match) return today.slice(0, 7);
  const year = Number(match[1]);
  if (year < 2000 || year > 2100) return today.slice(0, 7);
  return `${match[1]}-${match[2]}`;
}

export function shiftMonth(month: string, delta: number) {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthTitle(month: string) {
  const [year, mon] = month.split("-");
  return `${year}년 ${Number(mon)}월`;
}

export function dayTitle(iso: string) {
  const [year, mon, day] = iso.split("-");
  return `${year}년 ${Number(mon)}월 ${Number(day)}일`;
}

export function monthCells(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const prevLast = new Date(Date.UTC(year, mon - 1, 0)).getUTCDate();
  const cells: { iso: string | null; label: number }[] = [];
  for (let index = 0; index < lead; index += 1) {
    cells.push({ iso: null, label: prevLast - lead + 1 + index });
  }
  for (let day = 1; day <= days; day += 1) {
    cells.push({ iso: `${month}-${String(day).padStart(2, "0")}`, label: day });
  }
  const tail = (lead + days) % 7;
  if (tail) {
    for (let day = 1; day <= 7 - tail; day += 1) cells.push({ iso: null, label: day });
  }
  return cells;
}

export function journalPath(month: string, staffId?: string, day?: string) {
  const query = new URLSearchParams({ month });
  if (staffId) query.set("staff", staffId);
  if (day) query.set("day", day);
  return `/erp/journal?${query}`;
}

export function dashboardPath(month: string, staffId?: string) {
  const query = new URLSearchParams({ month });
  if (staffId) query.set("staff", staffId);
  return `/erp/dashboard?${query}`;
}

export function canManageTags(role: string) {
  return role === "SUPER_ADMIN" || role === "MANAGER";
}

export function journalView(viewer: { id: string; role: string }, requested: string | undefined) {
  if (!requested || requested === viewer.id) return { ok: true as const, staffId: viewer.id, canWrite: true };
  if (viewer.role !== "SUPER_ADMIN") return { ok: false as const, message: "다른 직원의 업무일지는 볼 수 없습니다." };
  return { ok: true as const, staffId: requested, canWrite: false };
}

export function dashboardView(viewer: { id: string; role: string }, requested: string | undefined) {
  if (!requested || requested === "all") {
    return viewer.role === "SUPER_ADMIN"
      ? { ok: true as const, staffId: null }
      : { ok: true as const, staffId: viewer.id };
  }
  if (requested === viewer.id) return { ok: true as const, staffId: viewer.id };
  if (viewer.role !== "SUPER_ADMIN") return { ok: false as const, message: "다른 직원의 건수는 볼 수 없습니다." };
  return { ok: true as const, staffId: requested };
}

export type HashCommit =
  | { kind: "pending" }
  | { kind: "empty" }
  | { kind: "commit"; names: string[] };

export function parseHashCommit(raw: string): HashCommit {
  const at = raw.search(/[,，]/);
  if (at < 0) return { kind: "pending" };
  const names = [...new Set(raw.slice(0, at).split("#").map((part) => part.trim()).filter(Boolean))];
  if (names.length === 0) return { kind: "empty" };
  return { kind: "commit", names };
}

export function hashFragment(raw: string) {
  if (/[,，]/.test(raw) || !raw.includes("#")) return null;
  return raw.slice(raw.lastIndexOf("#") + 1).trim();
}

export function matchActiveTags(names: string[], tags: WorkTagView[]) {
  const unknown: string[] = [];
  const inactive: string[] = [];
  const matched: WorkTagView[] = [];
  for (const name of names) {
    const tag = tags.find((item) => item.name === name);
    if (!tag) unknown.push(name);
    else if (!tag.active) inactive.push(name);
    else if (!matched.some((item) => item.id === tag.id)) matched.push(tag);
  }
  return { unknown, inactive, tags: unknown.length || inactive.length ? [] : matched };
}

export function cleanTagName(value: string) {
  const name = value.trim();
  if (!name || name.length > 40 || /[#，,\n]/.test(name)) return null;
  return name;
}

export function cleanColor(value: string) {
  return COLOR.test(value) ? value.toLowerCase() : null;
}

export function cleanBody(value: string) {
  const body = value.replace(/\r\n/g, "\n").trim();
  if (body.length > 4000) return null;
  return body;
}

export function dashboardLabels(entries: { workDate: string; tags: WorkTagView[] }[]) {
  const counts = new Map<string, WorkTagView & { workDate: string; count: number }>();
  for (const entry of entries) {
    const seen = new Set<string>();
    for (const tag of entry.tags) {
      if (seen.has(tag.id)) continue;
      seen.add(tag.id);
      const key = `${entry.workDate}\n${tag.id}`;
      const row = counts.get(key);
      if (row) row.count += 1;
      else counts.set(key, { ...tag, workDate: entry.workDate, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
}

export function checkWorklogRules() {
  const home = { id: "home", name: "홈페이지", color: "#1A4AAC", active: true };
  const shoot = { id: "shoot", name: "촬영", color: "#0E7C66", active: true };
  const old = { id: "old", name: "종료", color: "#888888", active: false };
  const tags = [home, shoot, old];

  const pending = parseHashCommit("#홈페이지 #촬영");
  if (pending.kind !== "pending") throw new Error("space must not commit");
  const commit = parseHashCommit("#홈페이지 #촬영,");
  if (commit.kind !== "commit" || commit.names.join("|") !== "홈페이지|촬영") throw new Error("comma commits one bundle");
  const matched = matchActiveTags(commit.kind === "commit" ? commit.names : [], tags);
  if (matched.tags.length !== 2) throw new Error("two known names become one bundle");

  const missing = matchActiveTags(["없는이름"], tags);
  if (missing.tags.length || missing.unknown.join() !== "없는이름") throw new Error("unknown name creates nothing");
  const mixed = matchActiveTags(["홈페이지", "없는이름"], tags);
  if (mixed.tags.length) throw new Error("unknown name blocks the whole bundle");
  const retired = matchActiveTags(["종료"], tags);
  if (retired.tags.length || retired.inactive.join() !== "종료") throw new Error("inactive name is not a new tag");

  const labels = dashboardLabels([
    { workDate: "2026-12-11", tags: [home, home, shoot] },
    { workDate: "2026-12-11", tags: [home] },
    { workDate: "2026-12-11", tags: [] },
    { workDate: "2026-12-08", tags: [old] },
  ]);
  const homeCount = labels.find((row) => row.id === "home" && row.workDate === "2026-12-11");
  const shootCount = labels.find((row) => row.id === "shoot");
  const oldCount = labels.find((row) => row.id === "old");
  if (homeCount?.count !== 2 || shootCount?.count !== 1 || !oldCount) throw new Error("bundle counts dedupe inside one entry");

  const employee = { id: "emp", role: "EMPLOYEE" };
  const manager = { id: "mgr", role: "MANAGER" };
  const owner = { id: "own", role: "SUPER_ADMIN" };
  const other = journalView(employee, "emp2");
  if (other.ok) throw new Error("employee cannot open another journal");
  const ownerRead = journalView(owner, "emp");
  if (!ownerRead.ok || ownerRead.canWrite) throw new Error("owner reads another journal without write");
  if (journalView(manager, "emp").ok) throw new Error("manager cannot open another journal");
  if (canManageTags("EMPLOYEE") || !canManageTags("MANAGER") || !canManageTags("SUPER_ADMIN")) {
    throw new Error("only owner and manager manage tags");
  }
  const dashEmployee = dashboardView(employee, "emp2");
  if (dashEmployee.ok) throw new Error("employee dashboard rejects another staff");
  const dashSelf = dashboardView(manager, undefined);
  if (!dashSelf.ok || dashSelf.staffId !== "mgr") throw new Error("manager dashboard is own work");
  const dashAll = dashboardView(owner, undefined);
  if (!dashAll.ok || dashAll.staffId !== null) throw new Error("owner dashboard defaults to everyone");
  if (shiftMonth("2026-12", 1) !== "2027-01") throw new Error("month shift crosses the year");
  if (monthCells("2026-12").filter((cell) => cell.iso).length !== 31) throw new Error("december has 31 days");
}
