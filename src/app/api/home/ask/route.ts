import { NextResponse } from "next/server";
import { recordAsk } from "@/lib/home/asks";
import { respond } from "@/lib/home/cs-router";
import { version } from "@/lib/home/cs";
import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const hits = new Map<string, number[]>();

function allowQuestion(ip: string) {
  const now = Date.now();
  if (hits.size > 500) hits.clear();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (recent.length >= 10) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    history?: { question?: string; answer?: string }[];
  } | null;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const history = (Array.isArray(body?.history) ? body.history : [])
    .slice(-6)
    .flatMap((item) => {
      const question =
        typeof item?.question === "string"
          ? item.question.trim().slice(0, 500)
          : "";
      const answer =
        typeof item?.answer === "string"
          ? item.answer.trim().slice(0, 800)
          : "";
      return question && answer ? [{ question, answer }] : [];
    });
  if (message.length < 2 || message.length > 800) {
    return NextResponse.json(
      { error: "질문은 2자 이상 800자 이하로 적어 주세요." },
      { status: 400 },
    );
  }
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allowQuestion(ip)) {
    return NextResponse.json(
      { error: "질문이 너무 빠릅니다. 잠시 후 다시 검색해 주세요." },
      { status: 429 },
    );
  }

  const answer = await respond(
    message,
    history.map((x) => x.question),
  );
  const jar = await cookies();
  const old = jar.get("mz_cs")?.value;
  const session =
    history.length && old && /^[a-f0-9-]{36}$/.test(old) ? old : randomUUID();
  if (!history.length || !old)
    jar.set("mz_cs", session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1800,
      path: "/api/home/ask",
    });
  const row = await recordAsk({
    question: message,
    answer: answer.markdown,
    needsInquiry: answer.needsInquiry,
  }).catch(() => null);
  if (row && process.env.DATABASE_URL) {
    const { intent, source, gap } = answer;
    await prisma.osSetting
      .create({
        data: {
          key: "cs:trace:" + row.id,
          value: JSON.stringify({
            session,
            at: row.createdAt,
            version,
            intent,
            source,
            gap,
            corrected: /말고|아니라|아니요/.test(message),
          }),
        },
      })
      .catch(() => console.error("CS trace failed"));
  }
  return NextResponse.json(
    { ...answer, feedbackId: process.env.DATABASE_URL ? row?.id : undefined },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
