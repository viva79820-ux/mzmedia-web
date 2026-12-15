// 근로기준법 제54조(2026-12-10): 휴게 미이용은 본인이 요청하고 그날 근로가 정확히 4시간일 때만 적용한다.
// 4시간 판정은 출퇴근 원본 시각이다. 분 표기로 초가 잘려도 4시간을 넘으면 적용하지 않는다.
// 쉬지 않은 시간은 빼지 않고, 휴게가 부족하면 확인만 한다.

export const WAIVER_START = "2026-12-10";
const EXACT_FOUR_MS = 4 * 60 * 60 * 1000;

export type ScheduleKind = "FULL" | "AM" | "PM";

export const SCHEDULES: Record<ScheduleKind, { label: string; start: string; end: string; breakLabel: string }> = {
  FULL: { label: "풀타임", start: "09:00", end: "18:00", breakLabel: "12:00–13:00" },
  AM: { label: "오전", start: "09:00", end: "13:00", breakLabel: "" },
  PM: { label: "오후", start: "14:00", end: "18:00", breakLabel: "" },
};

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const LONG_DAY = 18 * 60;

export function seoulDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function seoulStamp(date: Date) {
  const timePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const time = timePart === "24:00" ? "00:00" : timePart;
  const [hour, minute] = time.split(":").map(Number);
  return { date: seoulDate(date), time, minutes: hour * 60 + minute };
}

export function atSeoul(workDate: string, hm: string, nextDay = false) {
  const [year, month, day] = workDate.split("-").map(Number);
  const [hour, minute] = hm.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day + (nextDay ? 1 : 0), hour - 9, minute));
}

export function formatHours(minutes: number) {
  return (minutes / 60).toFixed(2);
}

export function formatWhen(date: Date, workDate?: string) {
  const stamp = seoulStamp(date);
  if (!workDate || stamp.date === workDate) return stamp.time;
  return `${stamp.date.slice(5)} ${stamp.time}`;
}

export function formatStamp(date: Date) {
  const stamp = seoulStamp(date);
  return `${stamp.date} ${stamp.time}`;
}

function dayNumber(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function minutesFrom(date: Date, workDate: string) {
  const stamp = seoulStamp(date);
  return (dayNumber(stamp.date) - dayNumber(workDate)) * 1440 + stamp.minutes;
}

function overlap(start: number, end: number, from: number, to: number) {
  return Math.max(0, Math.min(end, to) - Math.max(start, from));
}

export function recordedBreakMinutes(spanStart: number, spanEnd: number, start: string, end: string) {
  if (!HM.test(start) || !HM.test(end)) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const from = sh * 60 + sm;
  let to = eh * 60 + em;
  if (to <= from) to += 1440;
  return overlap(spanStart, spanEnd, from, to) + overlap(spanStart, spanEnd, from + 1440, to + 1440);
}

export type WorkMath = {
  open: boolean;
  spanMinutes: number;
  breakMinutes: number;
  workMinutes: number;
  waiverApplied: boolean;
  needsReview: boolean;
  reviewReason: string;
};

export function workMath(input: {
  schedule: ScheduleKind;
  clockIn: Date;
  clockOut: Date | null;
  now: Date;
  workDate: string;
  breakStart: string;
  breakEnd: string;
  breakOverride: number | null;
  waiverActive: boolean;
}): WorkMath {
  const open = input.clockOut == null;
  const end = input.clockOut ?? input.now;
  const spanStart = minutesFrom(input.clockIn, input.workDate);
  const spanEnd = minutesFrom(end, input.workDate);
  const span = Math.max(0, spanEnd - spanStart);
  const recorded = recordedBreakMinutes(spanStart, spanEnd, input.breakStart, input.breakEnd);
  const granted = input.schedule === "FULL" ? overlap(spanStart, spanEnd, 12 * 60, 13 * 60) : 0;
  const part = input.schedule === "AM" || input.schedule === "PM";
  const elapsedMs = input.clockOut ? input.clockOut.getTime() - input.clockIn.getTime() : 0;
  const waiverFits = part
    && input.waiverActive
    && input.workDate >= WAIVER_START
    && elapsedMs === EXACT_FOUR_MS
    && recorded === 0;
  let breakMinutes = 0;
  let waiverApplied = false;
  if (input.breakOverride != null && !(waiverFits && input.breakOverride === 0)) {
    breakMinutes = Math.max(0, input.breakOverride);
  } else if (recorded > 0) {
    breakMinutes = recorded;
  } else if (waiverFits) {
    waiverApplied = true;
  } else if (input.schedule === "FULL") {
    breakMinutes = granted;
  }
  breakMinutes = Math.min(breakMinutes, span);
  const workMinutes = span - breakMinutes;
  const required = waiverApplied ? 0 : workMinutes >= 8 * 60 ? 60 : workMinutes >= 4 * 60 ? 30 : 0;
  const reasons: string[] = [];
  if (!open && breakMinutes < required) reasons.push("휴게 확인");
  if (!open && workMinutes > LONG_DAY) reasons.push("장시간 확인");
  return {
    open,
    spanMinutes: span,
    breakMinutes,
    workMinutes,
    waiverApplied,
    needsReview: reasons.length > 0,
    reviewReason: reasons.join(" · "),
  };
}

export function attendanceLine(name: string, math: WorkMath, clockIn: string, clockOut: string | null) {
  const hours = `${formatHours(math.workMinutes)}시간`;
  const review = math.needsReview ? " · 확인" : "";
  if (math.open) return `${name} · 로그인 · ${clockIn} · 현재 ${hours} · 미퇴근${review}`;
  return `${name} · 로그오프 · ${clockOut ?? "—"} · ${hours}${review}`;
}

export function completedMinutes(rows: { open: boolean; workMinutes: number }[]) {
  return rows.reduce((sum, row) => sum + (row.open ? 0 : row.workMinutes), 0);
}

export function monthCells(month: string) {
  const [year, mon] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(year, mon - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const cells: { date: string | null; day: number }[] = [];
  for (let index = 0; index < lead; index += 1) cells.push({ date: null, day: 0 });
  for (let day = 1; day <= count; day += 1) {
    cells.push({ date: `${month}-${String(day).padStart(2, "0")}`, day });
  }
  while (cells.length % 7) cells.push({ date: null, day: 0 });
  return cells;
}

export function shiftMonth(month: string, delta: number) {
  const [year, mon] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return next.toISOString().slice(0, 7);
}

export function clocksOn(workDate: string, start: string, end: string) {
  if (!HM.test(start) || (end && !HM.test(end))) return null;
  const clockIn = atSeoul(workDate, start);
  if (!end) return { clockIn, clockOut: null as Date | null };
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const clockOut = atSeoul(workDate, end, eh * 60 + em <= sh * 60 + sm);
  if (clockOut.getTime() <= clockIn.getTime()) return null;
  return { clockIn, clockOut };
}

export function isHm(value: string) {
  return HM.test(value);
}

function sample(schedule: ScheduleKind, start: string, end: string, extra: Partial<Parameters<typeof workMath>[0]> = {}) {
  const workDate = "2026-12-14";
  const clocks = clocksOn(workDate, start, end);
  if (!clocks?.clockOut) throw new Error(`bad sample ${start}-${end}`);
  return workMath({
    schedule,
    clockIn: clocks.clockIn,
    clockOut: clocks.clockOut,
    now: clocks.clockOut,
    workDate,
    breakStart: "",
    breakEnd: "",
    breakOverride: null,
    waiverActive: false,
    ...extra,
  });
}

export function assertAttendanceRules() {
  const full = sample("FULL", "09:00", "18:00");
  if (full.workMinutes !== 480 || full.breakMinutes !== 60 || full.needsReview || full.waiverApplied) {
    throw new Error(`full day expected 8h, got ${full.workMinutes}/${full.breakMinutes}`);
  }
  const morning = sample("AM", "09:00", "13:00", { waiverActive: true });
  if (!morning.waiverApplied || morning.workMinutes !== 240 || morning.breakMinutes !== 0 || morning.needsReview) {
    throw new Error("morning waiver should stay 4h with no break");
  }
  const afternoon = sample("PM", "14:00", "18:00", { waiverActive: true });
  if (!afternoon.waiverApplied || afternoon.workMinutes !== 240) throw new Error("afternoon waiver should stay 4h");
  const bare = sample("AM", "09:00", "13:00");
  if (bare.waiverApplied || bare.workMinutes !== 240 || !bare.needsReview) {
    throw new Error("4h without a waiver must stay 240 and be flagged");
  }
  const withdrawn = sample("AM", "09:00", "13:00", { waiverActive: false });
  if (withdrawn.waiverApplied || !withdrawn.needsReview) throw new Error("withdrawn waiver must not apply");
  const over = sample("AM", "09:00", "13:30", { waiverActive: true });
  if (over.waiverApplied || over.workMinutes !== 270 || over.breakMinutes !== 0 || !over.needsReview) {
    throw new Error("over 4h must ignore the waiver and keep the raw minutes");
  }
  const recorded = sample("AM", "09:00", "13:30", { waiverActive: true, breakStart: "12:00", breakEnd: "12:20" });
  if (recorded.waiverApplied || recorded.breakMinutes !== 20 || recorded.workMinutes !== 250) {
    throw new Error("recorded break must not be topped up");
  }
  const earlyClocks = clocksOn("2026-12-09", "09:00", "13:00");
  if (!earlyClocks?.clockOut) throw new Error("early sample");
  const beforeLaw = workMath({
    schedule: "AM",
    clockIn: earlyClocks.clockIn,
    clockOut: earlyClocks.clockOut,
    now: earlyClocks.clockOut,
    workDate: "2026-12-09",
    breakStart: "",
    breakEnd: "",
    breakOverride: null,
    waiverActive: true,
  });
  if (beforeLaw.waiverApplied || beforeLaw.workMinutes !== 240 || !beforeLaw.needsReview) {
    throw new Error("a waiver before 2026-12-10 must not apply");
  }
  const clocks = clocksOn("2026-12-14", "09:00", "13:00");
  if (!clocks?.clockOut) throw new Error("second sample");
  const overSeconds = workMath({
    schedule: "AM",
    clockIn: clocks.clockIn,
    clockOut: new Date(clocks.clockOut.getTime() + 30_000),
    now: clocks.clockOut,
    workDate: "2026-12-14",
    breakStart: "",
    breakEnd: "",
    breakOverride: null,
    waiverActive: true,
  });
  if (overSeconds.waiverApplied || overSeconds.spanMinutes !== 240 || !overSeconds.needsReview) {
    throw new Error("seconds past 4h must not pass the minute display as an exact waiver");
  }
  const early = sample("FULL", "09:00", "12:30");
  if (early.breakMinutes !== 30 || early.workMinutes !== 180 || early.needsReview) {
    throw new Error("full-time break is only the overlap with 12:00-13:00");
  }
  const cleared = sample("FULL", "09:00", "18:00", { breakOverride: 0 });
  if (cleared.workMinutes !== 540 || cleared.breakMinutes !== 0 || !cleared.needsReview) {
    throw new Error("a zero break correction must not invent a deduction");
  }
  const longClocks = clocksOn("2026-12-14", "09:00", "05:00");
  if (!longClocks?.clockOut) throw new Error("long sample");
  const long = workMath({
    schedule: "FULL",
    clockIn: longClocks.clockIn,
    clockOut: longClocks.clockOut,
    now: longClocks.clockOut,
    workDate: "2026-12-14",
    breakStart: "",
    breakEnd: "",
    breakOverride: null,
    waiverActive: false,
  });
  if (long.spanMinutes !== 20 * 60 || long.workMinutes !== 19 * 60 || !long.reviewReason.includes("장시간")) {
    throw new Error(`long day should be kept and flagged, got ${long.spanMinutes}/${long.workMinutes}`);
  }
  const open = workMath({
    schedule: "FULL",
    clockIn: atSeoul("2026-12-14", "09:00"),
    clockOut: null,
    now: atSeoul("2026-12-14", "15:00"),
    workDate: "2026-12-14",
    breakStart: "",
    breakEnd: "",
    breakOverride: null,
    waiverActive: false,
  });
  if (!open.open || completedMinutes([open, full]) !== 480) throw new Error("open days stay out of the completed total");
  const inStamp = seoulStamp(atSeoul("2026-12-14", "22:00"));
  const outStamp = seoulStamp(atSeoul("2026-12-14", "00:30", true));
  if (inStamp.date !== "2026-12-14" || inStamp.time !== "22:00") throw new Error("seoul clock-in stamp");
  if (outStamp.date !== "2026-12-15" || outStamp.time !== "00:30") throw new Error("next-day clock-out stamp");
  if (seoulDate(new Date("2026-12-14T15:30:00Z")) !== "2026-12-15") throw new Error("seoul date boundary");
  if (monthCells("2026-12").length % 7 !== 0) throw new Error("month grid");
}
