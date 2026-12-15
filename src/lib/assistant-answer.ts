import "server-only";

import { isMissingApprovalTable, loadOwnLeave, loadOwnRecentApprovals } from "@/lib/approval-store";
import { assistantExamples, classifyAssistantQuestion, hiddenScreen } from "@/lib/assistant-query";
import { pageAllowed } from "@/lib/erp-access";
import { journalPath, seoulToday } from "@/lib/worklog";
import { isMissingWorklogTable, loadJournal } from "@/lib/worklog-store";
import type { StaffRole } from "@/generated/prisma/client";

type Staff = { id: string; name: string; role: StaffRole };

export type AssistantReply = {
  answer: string;
  href?: string;
  linkLabel?: string;
  links?: { href: string; label: string }[];
  examples?: string[];
};

function countText(value: number | null) {
  return value === null ? "확인 필요" : String(value);
}

function examplesReply(answer: string): AssistantReply {
  return { answer, examples: assistantExamples() };
}

async function ownLeave(staff: Staff): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/leave"))) {
    return { answer: "연차/휴가 화면이 닫혀 있어 잔여 연차를 확인하지 않습니다." };
  }
  try {
    const data = await loadOwnLeave(staff);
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

async function ownApprovals(staff: Staff): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/approvals/list"))) {
    return { answer: "결재 리스트가 닫혀 있어 결재 상태를 확인하지 않습니다." };
  }
  try {
    const data = await loadOwnRecentApprovals(staff);
    if (data.rows.length === 0) {
      return {
        answer: "이번 달 본인이 올린 결재가 없습니다.",
        href: "/erp/approvals/list",
        linkLabel: "결재 리스트",
      };
    }
    const lines = data.rows.map((row) => `${row.number} ${row.title} ${row.status} ${row.step}`);
    return {
      answer: `이번 달 본인이 올린 결재입니다.\n${lines.join("\n")}`,
      href: "/erp/approvals/list",
      linkLabel: "결재 리스트",
      links: data.rows.map((row) => ({ href: `/erp/approvals/list/${row.id}`, label: row.number })),
    };
  } catch (error) {
    if (isMissingApprovalTable(error)) return { answer: "결재 저장소를 아직 적용하지 않았습니다." };
    throw error;
  }
}

async function ownJournal(staff: Staff): Promise<AssistantReply> {
  if (!(await pageAllowed(staff.role, "/erp/journal"))) {
    return { answer: "업무일지 화면이 닫혀 있어 오늘 일지를 확인하지 않습니다." };
  }
  const today = seoulToday();
  try {
    const data = await loadJournal(staff, { month: today.slice(0, 7), staff: staff.id, day: today });
    const entries = data.entries.filter((entry) => entry.workDate === today && entry.staffId === staff.id);
    const href = journalPath(today.slice(0, 7), undefined, today);
    if (data.denied || entries.length === 0) {
      return { answer: "오늘 업무일지가 없습니다.", href, linkLabel: "업무일지" };
    }
    const lines = entries.map((entry) => {
      const tags = entry.tags.map((tag) => tag.name).join(", ");
      return tags ? `${tags}\n${entry.body}` : entry.body;
    });
    return { answer: lines.join("\n"), href, linkLabel: "업무일지" };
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

export async function answerAssistant(staff: Staff, question: string): Promise<AssistantReply> {
  const kind = classifyAssistantQuestion(question);
  if (kind === "leave") return ownLeave(staff);
  if (kind === "approval") return ownApprovals(staff);
  if (kind === "journal") return ownJournal(staff);
  if (kind === "attendance") {
    return {
      answer: "출근 기록은 가치업에 있습니다. ERP에는 아직 미연동이라 출근 일수를 답하지 않습니다.",
    };
  }
  if (kind === "pay") {
    return examplesReply("시급, 주휴, 급여 합계는 답하지 않습니다. 금액은 추정하지 않습니다.");
  }
  if (kind === "other") {
    return examplesReply("다른 직원의 문서와 일지는 찾지 않습니다. 로그인한 본인 질문만 답합니다.");
  }
  if (kind === "hidden") return hiddenReply(staff, question);
  return examplesReply("확인할 수 있는 질문은 아래와 같습니다.");
}
