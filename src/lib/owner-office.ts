import "server-only";
import { reviewCs, rollback } from "@/lib/home/cs-review";
import { randomUUID } from "node:crypto";
import { prisma, getPool } from "@/lib/db";
import { stepAllows } from "@/lib/approval";
import { listAsks } from "@/lib/home/asks";
import { listInquiries } from "@/lib/home/store";

const root = "owner-office:v1:";
import { research } from "@/lib/office-research";
const now = () => new Date().toISOString();
const key = (s: string) => root + s;
const get = (s: string) =>
  prisma.osSetting.findUnique({ where: { key: key(s) } });
const set = (s: string, value: string) =>
  prisma.osSetting.upsert({
    where: { key: key(s) },
    create: { key: key(s), value },
    update: { value },
  });
const once = async (s: string, data: unknown) =>
  (
    await prisma.osSetting.createMany({
      data: [{ key: key(s), value: JSON.stringify(data) }],
      skipDuplicates: true,
    })
  ).count;
export type Note = {
  at: string;
  role: number;
  title: string;
  body: string;
  question?: string;
  by?: string;
};
export type Ticket = {
  id: string;
  title: string;
  source: string;
  at: string;
  summary: string;
  draft: string;
  status: string;
  version: number;
  history: string[];
};
const time = () => new Date(Date.now() + 32400000);
const day = () => time().toISOString().slice(0, 10);
export async function snapshot() {
  const [newQuotes, overdue, openLeads, follow, asks, home] = await Promise.all(
    [
      prisma.estimateInquiry.count({ where: { status: "신규" } }),
      prisma.payment.aggregate({
        where: {
          OR: [
            { status: "OVERDUE" },
            { status: "PLANNED", dueDate: { not: "", lt: day() } },
          ],
        },
        _count: true,
        _sum: { amount: true },
      }),
      prisma.lead.count({
        where: { stage: { notIn: ["WON", "LOST", "ON_HOLD"] } },
      }),
      prisma.lead.findMany({
        where: {
          stage: { notIn: ["WON", "LOST", "ON_HOLD"] },
          nextContactDate: { not: "", lte: day() },
        },
        orderBy: { nextContactDate: "asc" },
        select: { title: true, nextContactDate: true },
        take: 10,
      }),
      listAsks(100),
      listInquiries(),
    ],
  );
  const recent = asks.filter(
    (a) => Date.parse(a.createdAt) > Date.now() - 86400000,
  );
  const pending = home.filter((x) => !x.reply.trim());
  const cs =
    "미답변 1:1 문의 " + pending.length + "건 · 신규 견적 " + newQuotes + "건";
  const finance =
    "기한 지난 입금 예정 " +
    overdue._count +
    "건 · " +
    (overdue._sum.amount || 0).toLocaleString("ko-KR") +
    "원";
  const sales =
    "진행 영업 " +
    openLeads +
    "건 · 오늘까지 후속 연락 대상 " +
    (follow.length === 10 ? "10건 이상" : follow.length + "건");
  const voice =
    "최근 AI 질문 100건 중 24시간 내 " +
    recent.length +
    "건, 추가 상담 필요 " +
    recent.filter((a) => a.needsInquiry).length +
    "건";
  return { cs, finance, sales, voice, pending, follow, recent, newQuotes };
}
function classify(s: string) {
  if (/불만|환불|항의|취소|오류/.test(s))
    return [
      "불편 접수",
      "불편을 겪으신 상황과 발생 시점을 알려주시면 관련 내역을 확인하겠습니다.",
    ];
  if (/영상|촬영|행사/.test(s))
    return [
      "영상·행사",
      "행사 일시와 장소, 촬영 범위와 편집본 용도를 확인할 수 있을까요?",
    ];
  if (/홈페이지|웹|사이트/.test(s))
    return [
      "웹 제작",
      "필요한 페이지와 주요 기능, 희망 공개일을 알려주실 수 있을까요?",
    ];
  if (/견적|가격|비용/.test(s))
    return [
      "견적 상담",
      "산출물 종류와 수량, 희망 일정을 알려주시면 견적 범위를 검토하겠습니다.",
    ];
  return [
    "일반 상담",
    "요청하신 내용과 관련해 우선 확인해야 할 사항이나 희망 일정이 있으실까요?",
  ];
}
async function tick() {
  const today = day();
  const s = await snapshot();
  const quotes = await prisma.estimateInquiry.findMany({
    where: { status: "신규" },
    select: { id: true, serviceName: true, message: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const inputs = [
    ...s.pending.map((x) => ({
      id: x.id,
      source: "1:1 문의",
      message: x.message,
      at: new Date(x.createdAt).toISOString(),
    })),
    ...quotes.map((x) => ({
      id: x.id,
      source: "견적",
      message: x.serviceName + " " + x.message,
      at: x.createdAt.toISOString(),
    })),
  ];
  const start = await prisma.osSetting.upsert({
    where: { key: key("start") },
    create: { key: key("start"), value: now() },
    update: {},
  });
  const eligible = inputs.filter(
    (x) => Date.parse(x.at) >= Date.parse(start.value) - 86400000,
  );
  const existing = await prisma.osSetting.findMany({
    where: { key: { startsWith: key("case:") } },
    select: { key: true },
  });
  const ids = new Set(existing.map((x) => x.key));
  for (const x of eligible
    .filter((x) => !ids.has(key("case:" + x.id)))
    .slice(0, 12)) {
    const [title, question] = classify(x.message);
    const card: Ticket = {
      id: x.id,
      title,
      source: x.source,
      at: x.at,
      summary: x.message.slice(0, 1600),
      draft: "안녕하세요. MZ MEDIA입니다. " + question,
      status: "결재 대기",
      version: 1,
      history: [
        now() +
          " CS 담당 분류 · 운영실장 배정 · 제안서 담당 회신안 작성 · 자동 점검(가격·납기 확약 없는 표준 문안)",
      ],
    };
    await once("case:" + x.id, card);
  }
  const record = (id: string, role: number, title: string, body: string) =>
    once("note:" + id, { at: now(), role, title, body });
  const topics = s.recent
    .filter((a) => a.needsInquiry)
    .map((a) => classify(a.question)[0]);

  const issue = await research(today).catch(() => null);
  const quality = await reviewCs(s.recent, today).catch(
    () => "CS 개선 점검 실패",
  );
  if (issue?.review)
    await record("review:" + today, 0, "선임연구원 → 운영실장", issue.review);
  const clipping =
    issue?.sections
      .map(
        (x) => x.name + " " + (x.failed ? "수집 실패" : x.items.length + "건"),
      )
      .join(" · ") || "수집 실패";
  await record("admin:" + today, 1, "행정실장 · 입금 점검", s.finance);
  await record(
    "brief:" + today,
    0,
    "컨설턴트 · 아침 업무 보고",
    [
      s.cs,
      quality,
      s.voice,
      topics.length ? "CS 상담 유형 · " + [...new Set(topics)].join(", ") : "",
      s.finance,
      s.sales,
      "뉴스 연구원 · " + clipping,
      "사내강사 · " +
        (issue
          ? (issue.analyzed ? "AI 실습 수업" : "기본 수업") +
            " 4건 (경영·콘텐츠·개발·사무)"
          : "발행 실패"),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  await set("heartbeat", now());
}
async function salesReport() {
  const follow = await prisma.lead.findMany({
    where: {
      stage: { notIn: ["WON", "LOST", "ON_HOLD"] },
      nextContactDate: { not: "", lte: day() },
    },
    orderBy: { nextContactDate: "asc" },
    select: { title: true, nextContactDate: true },
    take: 10,
  });
  await once("note:sales:" + day(), {
    at: now(),
    role: 0,
    title: "영업 기회 점검",
    body: follow.length
      ? follow.map((x) => x.nextContactDate + " · " + x.title).join("\n")
      : "오늘까지 후속 연락이 예정된 진행 영업 건이 없습니다.",
  });
}
export async function runOffice(job: string) {
  if ((await get("pause"))?.value === "on") return "paused";
  const slot = day() + ":" + job;
  const stamp = now();
  const k = "slot:" + slot;
  if (!(await once(k, stamp))) {
    const prior = await get(k);
    if (prior?.value === "done") return "duplicate";
    if (!prior || prior.updatedAt.getTime() > Date.now() - 120000)
      return "busy";
    if (
      !(
        await prisma.osSetting.updateMany({
          where: { key: key(k), value: prior.value },
          data: { value: JSON.stringify(stamp) },
        })
      ).count
    )
      return "busy";
  }
  try {
    if (job === "morning") await tick();
    else if (job === "sales") await salesReport();
    else await research(day());
    await set(k, "done");
    await prisma.osSetting.deleteMany({
      where: {
        key: { startsWith: key("slot:") },
        updatedAt: { lt: new Date(Date.now() - 7 * 86400000) },
      },
    });
    return "ok";
  } catch (e) {
    await prisma.osSetting.deleteMany({
      where: { key: key(k), value: JSON.stringify(stamp) },
    });
    throw e;
  }
}
export async function healthy() {
  const row = await get("heartbeat");
  return !!row && Date.parse(row.value) > Date.now() - 90000000;
}
export async function overview(id: string) {
  const [beat, pause, notes, cases, docs, aliases] = await Promise.all([
    get("heartbeat"),
    get("pause"),
    prisma.osSetting.findMany({
      where: { key: { startsWith: key("note:") } },
      orderBy: { updatedAt: "desc" },
      take: 80,
    }),
    prisma.osSetting.findMany({
      where: { key: { startsWith: key("case:") } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.approvalDocument.findMany({
      where: {
        status: "PENDING",
        steps: {
          some: {
            OR: [
              { kind: "ROLE", role: "SUPER_ADMIN" },
              { kind: "STAFF", staffId: id },
            ],
          },
        },
      },
      select: {
        id: true,
        title: true,
        currentStep: true,
        steps: {
          select: { order: true, kind: true, role: true, staffId: true },
        },
      },
    }),
    prisma.osSetting.findUnique({ where: { key: "owner-office:cs:aliases" } }),
  ]);
  return {
    canUndo: !!aliases && Array.isArray(JSON.parse(aliases.value).prev),
    fresh: !!beat && Date.now() - Date.parse(beat.value) < 90000000,
    at: beat?.value || "",
    paused: pause?.value === "on",
    scheduler: process.env.VERCEL_ENV === "production",
    ai: !!process.env.OPENAI_API_KEY?.trim(),
    notes: notes
      .map((x) => JSON.parse(x.value) as Note)
      .filter((n) => !n.by || n.by === id),
    cases: cases.map((x) => JSON.parse(x.value) as Ticket),
    docs: docs
      .filter((d) =>
        d.steps.some(
          (x) =>
            x.order === d.currentStep &&
            stepAllows({ id, role: "SUPER_ADMIN" }, x),
        ),
      )
      .map(({ id, title }) => ({ id, title })),
  };
}
export async function command(by: string, b: Record<string, unknown>) {
  if (b.action === "rollback") {
    const changed = await rollback();
    if (changed)
      await once("note:" + randomUUID(), {
        title: "컨설턴트 · CS",
        role: 2,
        by,
        at: now(),
        body: "직전 자동 개선을 되돌렸습니다.",
      });
    return changed;
  }
  if (b.action === "pause" && typeof b.pause === "boolean") {
    await set("pause", b.pause ? "on" : "off");
    await once("note:" + randomUUID(), {
      title: "대표 설정",
      role: 0,
      by,
      at: now(),
      body: b.pause ? "자동 처리 중지" : "자동 처리 재개",
    });
    return true;
  }
  const text = typeof b.text === "string" ? b.text.trim() : "";
  if (text.length > 4000) return false;
  if (b.action === "ask" && text) {
    const role = 2;
    const s = await snapshot();
    const recent = await prisma.osSetting.findMany({
      where: { key: { startsWith: key("note:brief:") } },
      orderBy: { updatedAt: "desc" },
      take: 1,
    });
    const facts = [
      s.cs,
      s.finance,
      s.sales,
      s.voice,
      recent[0] ? JSON.parse(recent[0].value).body : "",
    ].join("\n");
    const rows = await prisma.osSetting.findMany({
      where: { key: { startsWith: key("note:chat:" + by + ":" + role + ":") } },
      orderBy: { updatedAt: "desc" },
      take: 4,
    });
    const previous = rows.reverse().map((x) => {
      const n = JSON.parse(x.value);
      return [n.question, n.body];
    });
    let body = "";
    const token = process.env.OPENAI_API_KEY?.trim();
    if (token) {
      try {
        const r = await fetch(
          (
            process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
          ).replace(/\/$/, "") + "/chat/completions",
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(24000),
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
              max_completion_tokens: 1100,
              messages: [
                {
                  role: "system",
                  content:
                    "MZ MEDIA " +
                    "컨설턴트" +
                    "으로 대표에게 한국어로 답한다. ERP 통계와 대화를 근거로 분석과 초안 작성만 한다. 수행하지 않은 발송, 변경, 배정, 결재, 예약을 주장하지 않는다. 대표의 직접 대화 상대는 컨설턴트다. 컨설턴트 직속은 운영실장과 행정실장이다. 운영실장 아래 CS 담당, 제안서 담당, 선임연구원이 있다. 선임연구원은 뉴스 연구원·선임마케터·선임개발자의 자료를 검수한다. 행정실장은 선임사무원을 관리한다. 컨설턴트는 대표 교육도 담당한다. 자료에 없는 정보는 모른다고 알린다.",
                },
                {
                  role: "user",
                  content: JSON.stringify({ facts, previous, text }),
                },
              ],
            }),
          },
        );
        if (r.ok)
          body = (await r.json()).choices?.[0]?.message?.content?.trim() || "";
      } catch {
        body = "";
      }
    }
    if (!body) body = "AI 답변을 받지 못해 ERP 집계만 표시합니다.\n" + facts;
    await once("note:chat:" + by + ":" + role + ":" + randomUUID(), {
      by,
      role,
      at: now(),
      title: "컨설턴트",
      question: text,
      body,
    });
    return true;
  }
  if (
    b.action === "decide" &&
    typeof b.id === "string" &&
    typeof b.result === "string" &&
    ["승인", "보완 요청", "반려", "다시 상신"].includes(b.result)
  ) {
    const row = await get("case:" + b.id);
    if (!row) return false;
    const a: Ticket = JSON.parse(row.value);
    const revise = b.result === "다시 상신";
    if (
      a.version !== b.version ||
      (a.status !== (revise ? "보완 요청" : "결재 대기") &&
        !(a.status === "보완 요청" && b.result === "반려")) ||
      (!text && b.result !== "승인")
    )
      return false;
    if (b.result === "승인" || revise) {
      const pending =
        a.source === "견적"
          ? await prisma.estimateInquiry.count({
              where: { id: a.id, status: "신규" },
            })
          : (
              await getPool().query(
                "SELECT 1 FROM \"HomeInquiry\" WHERE id=$1 AND trim(reply)=''",
                [a.id],
              )
            ).rowCount;
      if (!pending) return false;
    }
    a.history.push(
      now() + " " + by + " · " + a.version + "판 " + b.result + " " + text,
    );
    if (revise) {
      a.history.push("이전 문안 · " + a.draft);
      a.version++;
      a.draft = text;
    }
    a.status = revise ? "결재 대기" : b.result;
    return !!(
      await prisma.osSetting.updateMany({
        where: { key: row.key, value: row.value },
        data: { value: JSON.stringify(a) },
      })
    ).count;
  }
  return false;
}
