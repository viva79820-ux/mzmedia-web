import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canUseTeamChat } from "@/lib/os";
import { STAFF_COOKIE, verifyStaffToken } from "@/lib/staff-auth";

export const runtime = "nodejs";

const pageSize = 200;

function fail(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHORIZED") {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  console.error(error);
  return NextResponse.json({ ok: false }, { status: 500 });
}

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

async function teamStaff() {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return { error: 401 as const };
  const session = await verifyStaffToken(token);
  if (!session) return { error: 401 as const };
  const staff = await prisma.staff.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, role: true, active: true },
  });
  if (!staff) return { error: 401 as const };
  if (!staff.active || !canUseTeamChat(staff.role)) return { error: 403 as const };
  return { staff };
}

function present(message: { id: string; authorId: string | null; authorName: string; body: string; createdAt: Date }, staffId: string) {
  return {
    id: message.id,
    authorName: message.authorName,
    body: message.body,
    createdAt: message.createdAt,
    mine: message.authorId === staffId,
  };
}

function olderThan(message: { createdAt: Date; id: string }) {
  return {
    OR: [
      { createdAt: { lt: message.createdAt } },
      { AND: [{ createdAt: message.createdAt }, { id: { lt: message.id } }] },
    ],
  };
}

function newerThan(message: { createdAt: Date; id: string }) {
  return {
    OR: [
      { createdAt: { gt: message.createdAt } },
      { AND: [{ createdAt: message.createdAt }, { id: { gt: message.id } }] },
    ],
  };
}

function rejectsMutation(request: Request) {
  const url = new URL(request.url);
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  return (
    request.headers.get("origin") !== origin ||
    !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")
  );
}

export async function GET(request: Request) {
  try {
    const gate = await teamStaff();
    if ("error" in gate) return NextResponse.json({ ok: false }, { status: gate.error });
    const url = new URL(request.url);
    if (url.searchParams.get("unread") === "1") {
      const read = await prisma.teamRead.findUnique({ where: { staffId: gate.staff.id } });
      const unread = await prisma.teamMessage.count({
        where: {
          NOT: { authorId: gate.staff.id },
          ...(read ? { createdAt: { gt: read.readAt } } : {}),
        },
      });
      return NextResponse.json({ unread });
    }

    const before = url.searchParams.get("before") ?? "";
    const after = url.searchParams.get("after") ?? "";
    if (before) {
      const cursor = await prisma.teamMessage.findUnique({ where: { id: before } });
      if (!cursor) return jsonError("메시지를 찾을 수 없습니다.", 404);
      const rows = await prisma.teamMessage.findMany({
        where: olderThan(cursor),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: pageSize + 1,
      });
      const hasMore = rows.length > pageSize;
      return NextResponse.json({
        hasMore,
        messages: rows.slice(0, pageSize).reverse().map((message) => present(message, gate.staff.id)),
      });
    }
    if (after) {
      const cursor = await prisma.teamMessage.findUnique({ where: { id: after } });
      if (!cursor) return NextResponse.json({ messages: [] });
      const rows = await prisma.teamMessage.findMany({
        where: newerThan(cursor),
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: pageSize,
      });
      return NextResponse.json({ messages: rows.map((message) => present(message, gate.staff.id)) });
    }

    const rows = await prisma.teamMessage.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: pageSize + 1,
    });
    const hasMore = rows.length > pageSize;
    return NextResponse.json({
      hasMore,
      messages: rows.slice(0, pageSize).reverse().map((message) => present(message, gate.staff.id)),
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const gate = await teamStaff();
    if ("error" in gate) return NextResponse.json({ ok: false }, { status: gate.error });
    if (rejectsMutation(request)) return jsonError("대화 화면에서 다시 보내 주세요.", 403);
    const body = (await request.json().catch(() => null)) as { body?: unknown; read?: unknown } | null;
    if (!body || typeof body !== "object") return jsonError("요청을 확인해 주세요.", 400);
    if (body.read === true) {
      await prisma.teamRead.upsert({
        where: { staffId: gate.staff.id },
        create: { staffId: gate.staff.id, readAt: new Date() },
        update: { readAt: new Date() },
      });
      return NextResponse.json({ ok: true });
    }
    const text = typeof body.body === "string" ? body.body.trim() : "";
    if (!text) return jsonError("메시지를 입력해 주세요.", 400);
    if (text.length > 2000) return jsonError("메시지는 2000자까지 보낼 수 있습니다.", 400);
    const message = await prisma.teamMessage.create({
      data: { authorId: gate.staff.id, authorName: gate.staff.name, body: text },
    });
    return NextResponse.json({ ok: true, message: present(message, gate.staff.id) });
  } catch (error) {
    return fail(error);
  }
}
