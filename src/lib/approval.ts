export type FieldKind = "name" | "text" | "date" | "long";

export type FieldDef = { key: string; label: string; kind: FieldKind };

export type StepInput = { kind: "STAFF"; staffId: string } | { kind: "ROLE"; role: "MANAGER" | "SUPER_ADMIN" };

export type Decision = "APPROVE" | "REJECT" | "WITHDRAW";

export type DocStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

export const BUILTIN_FORMS: { key: string; name: string; labels: string[] }[] = [
  { key: "leave", name: "휴가신청서", labels: ["신청자", "직급", "시작일", "종료일", "사유"] },
  { key: "resign", name: "사직서", labels: ["신청자", "직급", "입사일", "사직 희망일", "사유"] },
  { key: "handoff", name: "업무 인수인계서", labels: ["인계자", "인수자", "인계일", "담당 업무", "진행 중 업무", "자료 위치"] },
];

const DATE_LABELS = new Set(["시작일", "종료일", "입사일", "사직 희망일", "인계일"]);
const LONG_LABELS = new Set(["사유", "담당 업무", "진행 중 업무", "자료 위치"]);

export function kindForLabel(label: string): FieldKind {
  if (label === "신청자" || label === "인계자") return "name";
  if (DATE_LABELS.has(label)) return "date";
  if (LONG_LABELS.has(label)) return "long";
  return "text";
}

export function isIsoDate(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isDocumentId(value: string | undefined): value is string {
  return !!value && /^[\w-]{1,128}$/.test(value);
}

export function isClientToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function seoulToday(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function seoulDay(date: Date) {
  return seoulToday(date);
}

export function seoulStamp(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function weekdaysInclusive(start: string, end: string) {
  if (!isIsoDate(start) || !isIsoDate(end) || start > end) return null;
  let count = 0;
  const [year, month, day] = start.split("-").map(Number);
  const cursor = new Date(Date.UTC(year, month - 1, day));
  const last = end;
  for (let guard = 0; guard < 370; guard += 1) {
    const iso = cursor.toISOString().slice(0, 10);
    if (iso > last) return count;
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return null;
}

export function fieldsFromLabels(labels: string[]): FieldDef[] | string {
  const cleaned = labels.map((label) => label.trim()).filter(Boolean);
  if (cleaned.length < 1 || cleaned.length > 12) return "필수 항목을 1개에서 12개까지 적어 주세요.";
  if (new Set(cleaned).size !== cleaned.length) return "같은 항목 이름이 두 번 있습니다.";
  if (cleaned.some((label) => label.length > 40 || label.includes(","))) return "항목 이름을 확인해 주세요.";
  return cleaned.map((label, index) => ({ key: `f${index}`, label, kind: kindForLabel(label) }));
}

export function readFields(value: unknown): FieldDef[] {
  if (!Array.isArray(value)) return [];
  const fields: FieldDef[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as { key?: unknown; label?: unknown; kind?: unknown };
    if (typeof row.key !== "string" || typeof row.label !== "string") continue;
    const kind = row.kind === "name" || row.kind === "date" || row.kind === "long" || row.kind === "text" ? row.kind : "text";
    fields.push({ key: row.key, label: row.label, kind });
  }
  return fields;
}

export function parseSteps(value: unknown): StepInput[] | string {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) return "결재 단계를 1개에서 8개까지 지정해 주세요.";
  const steps: StepInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return "결재 단계를 확인해 주세요.";
    const row = item as { kind?: unknown; staffId?: unknown; role?: unknown };
    if (row.kind === "ROLE" && (row.role === "MANAGER" || row.role === "SUPER_ADMIN")) {
      steps.push({ kind: "ROLE", role: row.role });
      continue;
    }
    if (row.kind === "STAFF" && typeof row.staffId === "string" && isDocumentId(row.staffId)) {
      steps.push({ kind: "STAFF", staffId: row.staffId });
      continue;
    }
    return "결재 단계는 활성 직원 또는 관리자·대표 권한만 지정할 수 있습니다.";
  }
  return steps;
}

export function roleStepLabel(role: string) {
  if (role === "SUPER_ADMIN") return "대표";
  if (role === "MANAGER") return "관리자";
  return "권한";
}

export function statusLabel(status: string) {
  if (status === "APPROVED") return "승인";
  if (status === "REJECTED") return "반려";
  if (status === "WITHDRAWN") return "회수";
  return "진행중";
}

export function actionLabel(action: string) {
  if (action === "APPROVE") return "승인";
  if (action === "REJECT") return "반려";
  if (action === "WITHDRAW") return "회수";
  return action;
}

export function currentStepText(status: string, currentStep: number, steps: { order: number; label: string }[]) {
  if (status !== "PENDING") return "완료";
  const step = steps.find((item) => item.order === currentStep);
  return step ? `${step.order}단계 ${step.label}` : "완료";
}

export function stepAllows(
  viewer: { id: string; role: string },
  step: { kind: string; staffId?: string | null; role?: string | null },
) {
  if (step.kind === "STAFF") return step.staffId === viewer.id;
  if (step.kind === "ROLE" && (step.role === "MANAGER" || step.role === "SUPER_ADMIN")) return viewer.role === step.role;
  return false;
}

export function canReadDocument(
  viewer: { id: string; role: string },
  doc: { submitterId: string; steps: { kind: string; staffId?: string | null; role?: string | null }[] },
) {
  if (doc.submitterId === viewer.id) return true;
  return doc.steps.some((step) => stepAllows(viewer, step));
}

export function decideNext(input: {
  action: Decision;
  status: string;
  currentStep: number;
  stepCount: number;
  isSubmitter: boolean;
  currentStepAllows: boolean;
}): { status: DocStatus; currentStep: number } | { error: string; http: number } {
  if (input.status !== "PENDING") return { error: "이미 끝난 문서입니다.", http: 409 };
  if (input.action === "WITHDRAW") {
    if (!input.isSubmitter || input.currentStep !== 1) return { error: "첫 처리 전에만 회수할 수 있습니다.", http: 409 };
    return { status: "WITHDRAWN", currentStep: 1 };
  }
  if (!input.currentStepAllows) return { error: "현재 단계 대상만 처리할 수 있습니다.", http: 403 };
  if (input.action === "REJECT") return { status: "REJECTED", currentStep: input.currentStep };
  if (input.currentStep >= input.stepCount) return { status: "APPROVED", currentStep: input.currentStep };
  return { status: "PENDING", currentStep: input.currentStep + 1 };
}

export function fieldValue(fields: FieldDef[], values: Record<string, string>, label: string) {
  const field = fields.find((item) => item.label === label);
  return field ? values[field.key] ?? "" : "";
}

export function documentTitle(formKey: string, formName: string, fields: FieldDef[], values: Record<string, string>) {
  if (formKey === "leave") {
    const start = fieldValue(fields, values, "시작일");
    const end = fieldValue(fields, values, "종료일");
    if (start && end) return `${start.slice(5).replace("-", "/")}–${end.slice(5).replace("-", "/")} 연차`;
  }
  if (formKey === "resign") {
    const wish = fieldValue(fields, values, "사직 희망일");
    if (wish) return `사직 희망 ${wish}`;
  }
  if (formKey === "handoff") {
    const duty = fieldValue(fields, values, "담당 업무");
    if (duty) return duty.slice(0, 40);
  }
  return formName;
}

export function leaveWeekdays(formKey: string, fields: FieldDef[], values: Record<string, string>) {
  if (formKey !== "leave") return null;
  const start = fieldValue(fields, values, "시작일");
  const end = fieldValue(fields, values, "종료일");
  if (!start && !end) return null;
  return weekdaysInclusive(start, end);
}

export function readSubmission(fields: FieldDef[], input: unknown, staffName: string): Record<string, string> | string {
  if (!input || typeof input !== "object") return "입력 항목을 확인해 주세요.";
  const source = input as Record<string, unknown>;
  const values: Record<string, string> = {};
  for (const field of fields) {
    const picked = source[field.key];
    const raw = field.kind === "name" ? staffName.trim() : typeof picked === "string" ? picked.trim() : "";
    if (!raw) return `${field.label} 항목이 비어 있습니다.`;
    if (raw.length > 2000) return `${field.label} 항목이 너무 깁니다.`;
    if (field.kind === "date" && !isIsoDate(raw)) return `${field.label} 날짜를 확인해 주세요.`;
    values[field.key] = raw;
  }
  return values;
}

export function cleanDocumentBody(value: unknown) {
  if (typeof value !== "string") return "";
  const text = value.replace(/\u0000/g, "").trim();
  if (text.length > 8000) return null;
  return text;
}

export function listFilter(params: { year?: string; month?: string; day?: string; form?: string }, today: string) {
  const fallbackYear = Number(today.slice(0, 4));
  const year = Number(params.year ?? fallbackYear);
  const safeYear = year >= 2000 && year <= 2100 ? year : fallbackYear;
  const month = params.month === undefined ? Number(today.slice(5, 7)) : params.month === "" ? null : Number(params.month);
  const safeMonth = month === null || (month >= 1 && month <= 12) ? month : Number(today.slice(5, 7));
  const day = !params.day || safeMonth === null ? null : Number(params.day);
  const safeDay = day !== null && day >= 1 && day <= 31 ? day : null;
  const formKey = params.form && /^[\w-]{1,80}$/.test(params.form) ? params.form : "";
  return { year: safeYear, month: safeMonth, day: safeDay, formKey };
}

export function submittedRange(filter: { year: number; month: number | null; day: number | null }) {
  const pad = (value: number) => String(value).padStart(2, "0");
  if (filter.month && filter.day) {
    const iso = `${filter.year}-${pad(filter.month)}-${pad(filter.day)}`;
    if (!isIsoDate(iso)) return { gte: new Date(0), lt: new Date(0) };
    const gte = new Date(`${iso}T00:00:00+09:00`);
    return { gte, lt: new Date(gte.getTime() + 86_400_000) };
  }
  if (filter.month) {
    const gte = new Date(`${filter.year}-${pad(filter.month)}-01T00:00:00+09:00`);
    const next = filter.month === 12 ? `${filter.year + 1}-01-01` : `${filter.year}-${pad(filter.month + 1)}-01`;
    return { gte, lt: new Date(`${next}T00:00:00+09:00`) };
  }
  return {
    gte: new Date(`${filter.year}-01-01T00:00:00+09:00`),
    lt: new Date(`${filter.year + 1}-01-01T00:00:00+09:00`),
  };
}

export function firstQuery(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function checkApprovalRules() {
  const monday = weekdaysInclusive("2026-12-21", "2026-12-25");
  const span = weekdaysInclusive("2026-12-21", "2026-12-23");
  const weekend = weekdaysInclusive("2026-12-26", "2026-12-27");
  if (monday !== 5 || span !== 3 || weekend !== 0) throw new Error("weekday count");
  if (weekdaysInclusive("2026-12-23", "2026-12-21") !== null) throw new Error("reversed range");
  const fields = fieldsFromLabels(["신청자", "시작일", "종료일", "사유"]);
  if (!Array.isArray(fields) || fields.map((field) => field.label).join() !== "신청자,시작일,종료일,사유") {
    throw new Error("labels");
  }
  if (fieldsFromLabels([]) !== "필수 항목을 1개에서 12개까지 적어 주세요.") throw new Error("empty labels");
  if (!Array.isArray(parseSteps([{ kind: "ROLE", role: "MANAGER" }, { kind: "STAFF", staffId: "staff_1" }]))) {
    throw new Error("steps");
  }
  if (parseSteps([]) !== "결재 단계를 1개에서 8개까지 지정해 주세요.") throw new Error("zero steps");
  const manager = { id: "m", role: "MANAGER" };
  const owner = { id: "o", role: "SUPER_ADMIN" };
  const employee = { id: "e", role: "EMPLOYEE" };
  const roleStep = { kind: "ROLE", role: "MANAGER", staffId: null };
  const personStep = { kind: "STAFF", staffId: "e", role: null };
  if (!stepAllows(manager, roleStep) || stepAllows(owner, roleStep) || stepAllows(employee, roleStep)) {
    throw new Error("role step");
  }
  if (!stepAllows(employee, personStep) || stepAllows(manager, personStep)) throw new Error("person step");
  const doc = { submitterId: "e", steps: [roleStep, { kind: "ROLE", role: "SUPER_ADMIN", staffId: null }] };
  if (!canReadDocument(employee, doc) || !canReadDocument(manager, doc) || !canReadDocument(owner, doc)) {
    throw new Error("line read");
  }
  if (canReadDocument({ id: "x", role: "EMPLOYEE" }, doc)) throw new Error("outsider read");
  const moved = decideNext({
    action: "APPROVE",
    status: "PENDING",
    currentStep: 1,
    stepCount: 2,
    isSubmitter: false,
    currentStepAllows: true,
  });
  if (!("status" in moved) || moved.status !== "PENDING" || moved.currentStep !== 2) throw new Error("one step");
  const finished = decideNext({
    action: "APPROVE",
    status: "PENDING",
    currentStep: 2,
    stepCount: 2,
    isSubmitter: false,
    currentStepAllows: true,
  });
  if (!("status" in finished) || finished.status !== "APPROVED") throw new Error("final");
  const early = decideNext({
    action: "APPROVE",
    status: "PENDING",
    currentStep: 1,
    stepCount: 2,
    isSubmitter: false,
    currentStepAllows: false,
  });
  if (!("error" in early) || early.http !== 403) throw new Error("early approve");
  const rejected = decideNext({
    action: "REJECT",
    status: "PENDING",
    currentStep: 1,
    stepCount: 2,
    isSubmitter: false,
    currentStepAllows: true,
  });
  if (!("status" in rejected) || rejected.status !== "REJECTED") throw new Error("reject");
  const pulled = decideNext({
    action: "WITHDRAW",
    status: "PENDING",
    currentStep: 1,
    stepCount: 2,
    isSubmitter: true,
    currentStepAllows: false,
  });
  if (!("status" in pulled) || pulled.status !== "WITHDRAWN") throw new Error("withdraw");
  const late = decideNext({
    action: "WITHDRAW",
    status: "PENDING",
    currentStep: 2,
    stepCount: 2,
    isSubmitter: true,
    currentStepAllows: false,
  });
  if (!("error" in late)) throw new Error("late withdraw");
  const filter = listFilter({ day: "" }, "2026-12-15");
  if (filter.year !== 2026 || filter.month !== 12 || filter.day !== null) throw new Error("month filter");
  const names = BUILTIN_FORMS.map((form) => form.name).join();
  if (names !== "휴가신청서,사직서,업무 인수인계서") throw new Error("builtin names");
}
