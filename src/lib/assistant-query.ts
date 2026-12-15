export const ASSISTANT_EXAMPLES = [
  { label: "내 잔여 연차", query: "내 잔여 연차가 얼마야?" },
  { label: "내가 올린 최근 결재 상태", query: "내가 올린 최근 결재 상태는?" },
  { label: "오늘 내 업무일지", query: "오늘 내 업무일지는?" },
] as const;

export const ASSISTANT_TITLES = {
  leave: "내 잔여 연차",
  approval: "내가 올린 최근 결재 상태",
  journal: "오늘 내 업무일지",
} as const;

export type AssistantRecordKind = keyof typeof ASSISTANT_TITLES;

export type AssistantKind = "leave" | "approval" | "journal" | "attendance" | "pay" | "other" | "hidden" | "unsupported";

const EXAMPLE_TEXT = ASSISTANT_EXAMPLES.map((item) => item.query);

const ID_TOKEN = /\b(?:c[a-z0-9]{24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i;
const OTHER_PERSON = /다른\s*(직원|사람|사원)|타인|동료|남의/;
const PAY = /시급|주휴|급여|월급|연봉|임금|식대|수당/;
const ATTENDANCE = /출근|퇴근|출결|근로\s*시간|근무\s*시간|출근\s*일/;
const HIDDEN = /오더|매출|레거시|원가|미수/;
const LEAVE = /잔여\s*연차|연차\s*잔여|남은\s*연차|연차\s*며칠|연차가\s*몇|연차\s*얼마/;

const KNOWN = new Set([
  "잔여", "남은", "본인", "나의", "내가", "저는", "최근", "상신", "오늘", "업무", "업무일지",
  "일지", "결재", "상태", "연차", "휴가", "얼마", "알려", "알려줘", "주세요", "이번", "올린",
  "확인", "며칠", "남았", "있어", "어떻게", "현황", "쓴", "작성", "달",
]);

function normalize(raw: string) {
  return raw.replace(/\s+/g, " ").trim().replace(/[?？!！.。]+$/g, "");
}

function knownToken(token: string) {
  const bare = token.replace(/(은|는|이|가|을|를|의|도|만|야|요|한|해|줘|어)$/u, "");
  return bare.length < 2 || KNOWN.has(bare) || KNOWN.has(token);
}

function hasUnknownName(text: string) {
  return text.replace(/[^\s가-힣]/g, " ").split(/\s+/).filter(Boolean).some((token) => !knownToken(token));
}

export function classifyAssistantQuestion(raw: string): AssistantKind {
  const text = normalize(raw);
  if (!text || text.length > 200) return "unsupported";
  if (ID_TOKEN.test(text) || OTHER_PERSON.test(text)) return "other";
  if (PAY.test(text)) return "pay";
  if (ATTENDANCE.test(text)) return "attendance";
  if (HIDDEN.test(text)) return "hidden";
  const approval = /(결재|상신)/.test(text) && /상태|최근|올린|상신|현황/.test(text);
  const journal = /오늘/.test(text) && /업무\s*일지|일지/.test(text);
  const leave = LEAVE.test(text);
  const kind: AssistantKind | null = approval ? "approval" : journal ? "journal" : leave ? "leave" : null;
  if (!kind) return "unsupported";
  if (hasUnknownName(text)) return "other";
  return kind;
}

export function assistantExamples() {
  return [...EXAMPLE_TEXT];
}

export function recordedTitle(raw: string): { kind: AssistantRecordKind; title: string } | null {
  const kind = classifyAssistantQuestion(raw);
  if (kind !== "leave" && kind !== "approval" && kind !== "journal") return null;
  return { kind, title: ASSISTANT_TITLES[kind] };
}

export function hiddenScreen(text: string) {
  const clean = normalize(text);
  if (/레거시/.test(clean)) return "/os/legacy/orders";
  if (/오더/.test(clean)) return "/admin/orders";
  if (/원가/.test(clean)) return "/os/finance/costs";
  if (/미수|매출/.test(clean)) return "/os/money";
  return "/admin/orders";
}

function assertKind(question: string, kind: AssistantKind) {
  const got = classifyAssistantQuestion(question);
  if (got !== kind) throw new Error(`assistant ${kind}: ${question} -> ${got}`);
}

export function checkAssistantQuestions() {
  for (const example of ASSISTANT_EXAMPLES) {
    const kind = example.label.includes("연차") ? "leave" : example.label.includes("결재") ? "approval" : "journal";
    assertKind(example.query, kind);
  }
  for (const question of ["잔여 연차", "남은 연차 알려줘", "본인 연차 잔여", "나의 남은 연차", "연차 며칠 남았어"]) {
    assertKind(question, "leave");
  }
  for (const question of ["최근 결재 상태", "내 결재 상태", "본인 상신 현황", "내가 올린 결재"]) {
    assertKind(question, "approval");
  }
  for (const question of ["오늘 업무일지", "오늘의 일지", "오늘 내가 쓴 일지"]) {
    assertKind(question, "journal");
  }
  assertKind("연차 신청해줘", "unsupported");
  assertKind("어제 업무일지", "unsupported");
  assertKind("결재해줘", "unsupported");
  assertKind("오늘 날씨", "unsupported");
  assertKind("", "unsupported");
  assertKind("내 시급", "pay");
  assertKind("주휴수당 얼마야", "pay");
  assertKind("이번 달 내 출근 일수", "attendance");
  assertKind("오늘 출근했어", "attendance");
  assertKind("오더 관리에 있는 지난달 매출이 얼마야", "hidden");
  assertKind("다른 직원 잔여 연차", "other");
  assertKind("동료 오늘 업무일지", "other");
  assertKind("김도윤 잔여 연차", "other");
  assertKind(`내 잔여 연차 c${"a".repeat(24)}`, "other");
  assertKind(`오늘 일지 ${"01234567-89ab-4def-8123-456789abcdef"}`, "other");
  if (assistantExamples().length !== 3) throw new Error("assistant examples");
  const leave = recordedTitle("본인 연차 잔여 알려줘");
  const approval = recordedTitle("내가 올린 결재");
  const journal = recordedTitle("오늘 내가 쓴 일지");
  if (!leave || leave.title !== ASSISTANT_TITLES.leave) throw new Error("history leave title");
  if (!approval || approval.title !== ASSISTANT_TITLES.approval) throw new Error("history approval title");
  if (!journal || journal.title !== ASSISTANT_TITLES.journal) throw new Error("history journal title");
  if (recordedTitle("오늘 날씨") || recordedTitle("내 시급") || recordedTitle("어제 업무일지") || recordedTitle("다른 직원 잔여 연차")) {
    throw new Error("history must skip unsupported questions");
  }
}

checkAssistantQuestions();
