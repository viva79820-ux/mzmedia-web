import type { Prisma, StaffRole } from "@/generated/prisma/client";
import { canAssignWork, isProductionRole } from "@/lib/calendar";
import { prisma } from "@/lib/db";

type ChatStaff = { id: string; role: StaffRole };
type Notice = { kind: string; title: string; href: string };

const CHAT_NOTICE_TITLE = "프로젝트 대화";
const CHAT_PATH = "/os/chat";

export function canUseChat(role: StaffRole) {
  return canAssignWork(role) || isProductionRole(role);
}

export function roomSources(scope: { customerName?: string | { in: string[] }; assigneeId?: string | { in: string[] } }) {
  return { slot: scope, inbox: { ...scope, kind: "업무" } };
}

/** Customer rooms each staff member may open: managers see every room, production staff only rooms they are assigned to. */
export async function chatCustomersByStaff(staffs: ChatStaff[], only?: string[]) {
  const users = staffs.filter((staff) => canUseChat(staff.role));
  const assigneeIds = users.filter((staff) => isProductionRole(staff.role)).map((staff) => staff.id);
  const customerName = only ? { in: only } : undefined;
  const load = async (scope: Parameters<typeof roomSources>[0], byAssignee: boolean) => {
    const sources = roomSources(scope);
    const select = { customerName: true, assigneeId: byAssignee };
    const distinct: ("customerName" | "assigneeId")[] = byAssignee ? ["customerName", "assigneeId"] : ["customerName"];
    const [slots, inbox] = await Promise.all([
      prisma.workSlot.findMany({ where: sources.slot, select, distinct }),
      prisma.inboxItem.findMany({ where: sources.inbox, select, distinct }),
    ]);
    return [...slots, ...inbox].filter((row) => row.customerName);
  };
  const [all, assigned] = await Promise.all([
    users.some((staff) => canAssignWork(staff.role)) ? load({ customerName }, false) : [],
    assigneeIds.length > 0 ? load({ customerName, assigneeId: { in: assigneeIds } }, true) : [],
  ]);
  const allNames = new Set(all.map((row) => row.customerName));
  const result = new Map<string, Set<string>>();
  for (const staff of users) result.set(staff.id, canAssignWork(staff.role) ? allNames : new Set());
  for (const row of assigned) result.get(row.assigneeId ?? "")?.add(row.customerName);
  return result;
}

export async function chatCustomerNames(staff: ChatStaff) {
  const names = (await chatCustomersByStaff([staff])).get(staff.id) ?? new Set<string>();
  return [...names].sort((a, b) => a.localeCompare(b, "ko"));
}

const chatNoticeWhere = {
  kind: "GENERAL",
  OR: [{ title: CHAT_NOTICE_TITLE }, { href: { startsWith: CHAT_PATH } }],
} satisfies Prisma.OsNotificationWhereInput;

function isChatNotice(notice: Notice) {
  return notice.kind === "GENERAL" && (notice.title === CHAT_NOTICE_TITLE || notice.href.startsWith(CHAT_PATH));
}

/** Room of a chat notice, taken from its `/os/chat?customer=` link; null when the link names no room. */
function noticeCustomer(href: string) {
  try {
    const url = new URL(href, "http://local");
    if (url.pathname !== CHAT_PATH) return null;
    return url.searchParams.get("customer") || null;
  } catch {
    return null;
  }
}

/** Where clause that hides chat notices whose room the staff member can no longer open. */
export async function visibleNoticeWhere(staff: ChatStaff): Promise<Prisma.OsNotificationWhereInput> {
  const rows = await prisma.osNotification.findMany({
    where: { staffId: staff.id, ...chatNoticeWhere },
    select: { href: true },
    distinct: ["href"],
  });
  const customers = new Map(rows.map(({ href }) => [href, noticeCustomer(href)]));
  const names = [...new Set([...customers.values()].filter((name): name is string => Boolean(name)))];
  const allowed = names.length > 0 ? ((await chatCustomersByStaff([staff], names)).get(staff.id) ?? new Set<string>()) : new Set<string>();
  const hrefs = [...customers].filter(([, name]) => name && allowed.has(name)).map(([href]) => href);
  return { NOT: { ...chatNoticeWhere, href: { notIn: hrefs } } };
}

/** Drops chat notices whose recipient can no longer open the room, checking all rows with one access lookup. */
export async function filterVisibleNotices<
  T extends Notice & { staffId: string | null; staff: { role: StaffRole; active: boolean } | null },
>(rows: T[]) {
  const chat = rows.filter(isChatNotice);
  if (chat.length === 0) return rows;
  const staffs = new Map<string, ChatStaff>();
  for (const row of chat) {
    if (row.staffId && row.staff?.active) staffs.set(row.staffId, { id: row.staffId, role: row.staff.role });
  }
  const names = [...new Set(chat.map((row) => noticeCustomer(row.href)).filter((name): name is string => Boolean(name)))];
  const access = staffs.size > 0 && names.length > 0 ? await chatCustomersByStaff([...staffs.values()], names) : new Map<string, Set<string>>();
  return rows.filter((row) => {
    if (!isChatNotice(row)) return true;
    const name = noticeCustomer(row.href);
    return Boolean(name && row.staffId && access.get(row.staffId)?.has(name));
  });
}
