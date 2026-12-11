import { NextResponse } from "next/server";
import { visibleNoticeWhere } from "@/lib/chat-access";
import { prisma } from "@/lib/db";
import { sendDueAlertMail } from "@/lib/send-due-mail";
import { requireStaff } from "@/lib/staff-auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const staff = await requireStaff();
    await sendDueAlertMail().catch(() => undefined);
    const hideAmounts = staff.role !== "SUPER_ADMIN";
    const visible = await visibleNoticeWhere(staff);
    const where = hideAmounts
      ? { ...visible, staffId: staff.id, kind: { not: "OVERDUE_PAYMENT" as const } }
      : { ...visible, staffId: staff.id };
    const [notifications, unread] = await Promise.all([
      prisma.osNotification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 12,
        select: { id: true, title: true, body: true, href: true, readAt: true, createdAt: true },
      }),
      prisma.osNotification.count({ where: { ...where, readAt: null } }),
    ]);
    return NextResponse.json({ notifications, unread });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    console.error(error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
