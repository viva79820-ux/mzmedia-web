import "server-only";

import { isMissingApprovalTable, loadOwnLeave, loadOwnRecentApprovals } from "@/lib/approval-store";
import { ASSISTANT_TITLES, assistantExamples, classifyAssistantQuestion, hiddenScreen, resolveAssistantDay, type AssistantRecordKind } from "@/lib/assistant-query";
import { pageAllowed } from "@/lib/erp-access";
import { isIsoDate, journalPath, seoulToday } from "@/lib/worklog";
import { isMissingWorklogTable, loadJournal } from "@/lib/worklog-store";
import type { StaffRole } from "@/generated/prisma/client";

type Staff = { id: string; name: string; role: StaffRole };

export type AssistantReply = {
  answer: string;
  href?: string;
  linkLabel?: string;
  links?: { href: string; label: string }[];
  examples?: string[];
  withheld?: boolean;
};

export type AssistantRecord = { kind: AssistantRecordKind; title: string };

function countText(value: number | null) {
  return value === null ? "확인 필요" : String(value);
}

function examplesReply(answer: string): AssistantReply {
  return { answer, examples: assistantExamples() };
}

function askedDay(asOf?: string) {
  return asOf && isIsoDate(asOf) ? asOf : seoulToday();
}

async function ownLeave(staff: Staff, asOf?: string): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/leave"))) {
    return { answer: "연차/휴가 화면이 닫혀 있어 잔여 연차를 확인하지 않습니다.", withheld: true };
  }
  try {
    const data = await loadOwnLeave(staff, asOf);
    return {
      answer: `잔여 ${countText(data.remaining)}, 발생 ${countText(data.accrued)}, 사용 ${data.used}.`,
      href: "/erp/leave",
      linkLabel: "연차/휴가 화면",
    };
  } catch (error) {
    if (isMissingApprovalTable(error)) return { answer: "결재 저장소를 아직 적용하지 않았습니다." };
    throw error;
  }
}

async function ownApprovals(staff: Staff, asOf?: string): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/approvals/list"))) {
    return { answer: "결재 리스트가 닫혀 있어 결재 상태를 확인하지 않습니다.", withheld: true };
  }
  const day = askedDay(asOf);
  const href = `/erp/approvals/list?year=${day.slice(0, 4)}&month=${Number(day.slice(5, 7))}`;
  const monthLabel = `${day.slice(0, 4)}년 ${Number(day.slice(5, 7))}월`;
  try {
    const data = await loadOwnRecentApprovals(staff, day);
    if (data.rows.length === 0) {
      return {
        answer: `${monthLabel}에 본인이 올린 결재가 없습니다.`,
        href,
        linkLabel: "결재 리스트",
      };
    }
    const lines = data.rows.map((row) => `${row.number} ${row.title} ${row.status} ${row.step}`);
    return {
      answer: `${monthLabel}에 본인이 올린 결재입니다.\n${lines.join("\n")}`,
      href,
      linkLabel: "결재 리스트",
      links: data.rows.map((row) => ({ href: `/erp/approvals/list/${row.id}`, label: row.number })),
    };
  } catch (error) {
    if (isMissingApprovalTable(error)) return { answer: "결재 저장소를 아직 적용하지 않았습니다." };
    throw error;
  }
}

async function ownJournal(staff: Staff, asOf?: string, announce = false): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/journal"))) {
    return { answer: "업무일지 화면이 닫혀 있어 일지를 확인하지 않습니다.", withheld: true };
  }
  const day = askedDay(asOf);
  try {
    const data = await loadJournal(staff, { month: day.slice(0, 7), staff: staff.id, day });
    const entries = data.entries.filter((entry) => entry.workDate === day && entry.staffId === staff.id);
    const href = journalPath(day.slice(0, 7), undefined, day);
    if (data.denied || entries.length === 0) {
      return { answer: `${day} 업무일지가 없습니다.`, href, linkLabel: "업무일지" };
    }
    const lines = entries.map((entry) => {
      const tags = entry.tags.map((tag) => tag.name).join(", ");
      return tags ? `${tags}\n${entry.body}` : entry.body;
    });
    const body = lines.join("\n");
    return { answer: announce ? `${day} 업무일지입니다.\n${body}` : body, href, linkLabel: "업무일지" };
  } catch (error) {
    if (isMissingWorklogTable(error)) return { answer: "업무일지 저장소를 아직 적용하지 않았습니다." };
    throw error;
  }
}

async function hiddenReply(staff: Staff, question: string): Promise<AssistantReply> {
  const path = hiddenScreen(question);
  const open = await pageAllowed(staff.role, path);
  const answer = open
    ? "그 화면은 이 단계에서 찾지 않습니다. 금액은 추정하지 않습니다."
    : "볼 수 없는 자료입니다. 닫힌 화면은 근거로 쓰지 않습니다. 금액은 추정하지 않습니다.";
  return examplesReply(answer);
}

function saved(kind: AssistantRecordKind, reply: AssistantReply) {
  return { reply, record: { kind, title: ASSISTANT_TITLES[kind] } as AssistantRecord };
}

function periodDay(kind: AssistantRecordKind, askedOn: string) {
  return resolveAssistantDay(kind, askedOn) ?? undefined;
}

export async function answerAssistant(staff: Staff, question: string) {
  const kind = classifyAssistantQuestion(question);
  const today = seoulToday();
  if (kind === "leave") return saved(kind, await ownLeave(staff));
  if (kind === "approval") return saved(kind, await ownApprovals(staff));
  if (kind === "approvalPrevious") return saved(kind, await ownApprovals(staff, periodDay(kind, today)));
  if (kind === "journal") return saved(kind, await ownJournal(staff));
  if (kind === "journalYesterday") return saved(kind, await ownJournal(staff, periodDay(kind, today), true));
  if (kind === "attendance") {
    return { reply: { answer: "출근 기록은 가치업에 있습니다. ERP에는 아직 미연동이라 출근 일수를 답하지 않습니다." }, record: null };
  }
  if (kind === "pay") {
    return { reply: examplesReply("시급, 주휴, 급여 합계는 답하지 않습니다. 금액은 추정하지 않습니다."), record: null };
  }
  if (kind === "other") {
    return { reply: examplesReply("다른 직원의 문서와 일지는 찾지 않습니다. 로그인한 본인 질문만 답합니다."), record: null };
  }
  if (kind === "hidden") return { reply: await hiddenReply(staff, question), record: null };
  return { reply: examplesReply("확인할 수 있는 질문은 아래와 같습니다."), record: null };
}

export async function replayAssistant(staff: Staff, kind: string, askedOn: string): Promise<AssistantReply> {
  if (!isIsoDate(askedOn)) return { answer: "검색 이력을 다시 열 수 없습니다.", withheld: true };
  if (kind === "leave") return ownLeave(staff, askedOn);
  if (kind === "approval" || kind === "approvalPrevious") {
    const day = resolveAssistantDay(kind, askedOn);
    if (!day) return { answer: "검색 이력을 다시 열 수 없습니다.", withheld: true };
    return ownApprovals(staff, day);
  }
  if (kind === "journal" || kind === "journalYesterday") {
    const day = resolveAssistantDay(kind, askedOn);
    if (!day) return { answer: "검색 이력을 다시 열 수 없습니다.", withheld: true };
    return ownJournal(staff, day, kind === "journalYesterday");
  }
  return { answer: "검색 이력을 다시 열 수 없습니다.", withheld: true };
}
