import "server-only";

import { prisma } from "@/lib/db";
import { ASSISTANT_TITLES, type AssistantRecordKind } from "@/lib/assistant-query";

const HISTORY_LIMIT = 30;

export type AssistantHistoryItem = {
  id: string;
  title: string;
  kind: AssistantRecordKind;
  askedOn: string;
  askedClock: string;
};

const historySelect = {
  id: true,
  title: true,
  kind: true,
  askedOn: true,
  askedClock: true,
} as const;

export function seoulAsked(date = new Date()) {
  const stamp = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const [askedOn, askedClock] = stamp.split(" ");
  return { askedOn, askedClock };
}

function ownerWhere(staffId: string) {
  return { staffId };
}

function isHistoryId(value: string) {
  return /^[\w-]{1,128}$/.test(value);
}

function isRecordKind(value: string): value is AssistantRecordKind {
  return value === "leave" || value === "approval" || value === "journal";
}

export function isMissingHistoryTable(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  return code === "P2021" || code === "P2022";
}

export async function listOwnHistory(staffId: string): Promise<AssistantHistoryItem[]> {
  const rows = await prisma.assistantHistory.findMany({
    where: ownerWhere(staffId),
    orderBy: [{ askedOn: "desc" }, { askedClock: "desc" }, { id: "desc" }],
    take: HISTORY_LIMIT,
    select: historySelect,
  });
  return rows.filter((row): row is AssistantHistoryItem => isRecordKind(row.kind));
}

export async function loadOwnHistory(staffId: string, id: string): Promise<AssistantHistoryItem | null> {
  if (!isHistoryId(id)) return null;
  const row = await prisma.assistantHistory.findFirst({
    where: { id, ...ownerWhere(staffId) },
    select: historySelect,
  });
  if (!row || !isRecordKind(row.kind)) return null;
  return { ...row, kind: row.kind };
}

export async function saveAssistantHistory(staffId: string, kind: AssistantRecordKind, at = new Date()) {
  const asked = seoulAsked(at);
  const row = await prisma.assistantHistory.create({
    data: {
      staffId,
      title: ASSISTANT_TITLES[kind],
      kind,
      askedOn: asked.askedOn,
      askedClock: asked.askedClock,
    },
    select: historySelect,
  });
  if (!isRecordKind(row.kind) || row.title !== ASSISTANT_TITLES[kind]) throw new Error("assistant history");
  return { ...row, kind: row.kind };
}

function checkSeoulAsked() {
  const midnight = seoulAsked(new Date("2026-12-14T15:00:00.000Z"));
  if (midnight.askedOn !== "2026-12-15" || midnight.askedClock !== "00:00:00") {
    throw new Error(`seoul asked ${midnight.askedOn} ${midnight.askedClock}`);
  }
}

checkSeoulAsked();
