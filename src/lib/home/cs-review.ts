import { checkRules } from "./cs-check";
import { prisma } from "@/lib/db";
import { consult, version } from "./cs";
import type { HomeAsk } from "./asks";

const key = "owner-office:cs:aliases";
const glossary = [
  ["쇼릴", "영상 사례", "영상 사례"],
  ["포트폴료", "포트폴리오", "사례 선택"],
  ["작업샘플", "작업 사례", "사례 선택"],
  ["홈피제작", "홈페이지 제작", "웹 제작"],
  ["숏츠", "숏폼", "영상"],
  ["인별그램", "인스타그램", "인스타그램"],
  ["누리집", "웹사이트", "웹 제작"],
  ["모션그래픽", "영상", "영상"],
  ["카드뉴수", "카드뉴스", "카드뉴스"],
  ["홈패이지", "홈페이지", "웹 제작"],
  ["노트북대여료", "노트북 대여", "렌탈"],
] as const;
export function normalize(q: string, enabled: string[]) {
  for (const [word, replacement] of glossary)
    if (enabled.includes(word)) q = q.replaceAll(word, replacement);
  for (const rule of enabled)
    if (rule.startsWith("learn:")) {
      const [, word, target] = rule.split(":");
      if (
        word &&
        target &&
        phrase(q) === word &&
        Object.hasOwn(mapping, target)
      )
        return mapping[target];
    }
  return q;
}
export async function rules(): Promise<string[]> {
  if (!process.env.DATABASE_URL) return [];
  const row = await prisma.osSetting.findUnique({ where: { key } });
  if (!row) return [];
  const config = JSON.parse(row.value);
  return config.version === version && Array.isArray(config.enabled)
    ? config.enabled
    : [];
}
const mapping: Record<string, string> = {
  영상: "영상 제작",
  인스타그램: "인스타그램 운영",
  블로그: "블로그 제작",
  "웹 제작": "홈페이지 제작",
  카드뉴스: "카드뉴스",
  교육: "강의",
  중계: "행사 중계",
  검색: "블로그 상위 노출",
  마케팅: "마케팅",
  "디자인·인쇄": "명함 인쇄",
};
function phrase(q: string) {
  const word = q
    .trim()
    .replace(
      /\s*(문의|가능한가요|가능해요|해주세요|되나요|있나요|알려줘|알려주세요)[?.! ]*$/,
      "",
    )
    .trim();
  return /^[가-힣a-zA-Z]{3,18}$/.test(word) &&
    !/주소|이름|고객|연락|금액|얼마|계약|전화|가격|대표|견적|할인|비밀|계좌|상담|안녕|관리자|사용자|누구|어떻게|회사|제작|사례|포폴/.test(
      word,
    )
    ? word
    : "";
}
export function guard(enabled: string[]) {
  return checkRules((q) => normalize(q, enabled));
}
export async function rollback() {
  const row = await prisma.osSetting.findUnique({ where: { key } });
  if (!row) return false;
  const cfg = JSON.parse(row.value);
  if (!Array.isArray(cfg.prev)) return false;
  return !!(
    await prisma.osSetting.updateMany({
      where: { key, value: row.value },
      data: {
        value: JSON.stringify({
          version,
          enabled: cfg.prev,
          blocked: [
            ...(cfg.blocked || []),
            ...cfg.enabled.filter((x: string) => !cfg.prev.includes(x)),
          ],
        }),
      },
    })
  ).count;
}
export async function reviewCs(rows: HomeAsk[], day: string) {
  if (!rows.length) return "";
  const prev = await rules();
  const cfg = await prisma.osSetting.findUnique({ where: { key } });
  const blocked: string[] = cfg ? JSON.parse(cfg.value).blocked || [] : [];
  const enabled = [...prev];
  const traces = await prisma.osSetting.findMany({
    where: {
      key: { startsWith: "cs:trace:" },
      updatedAt: { gte: new Date(Date.now() - 30 * 86400000) },
    },
    orderBy: { updatedAt: "desc" },
    take: 1000,
  });
  const trace = new Map(
    traces.map((t) => [t.key.slice(9), JSON.parse(t.value)]),
  );
  const votes = new Map<string, Map<string, Set<string>>>();
  const pairs = new Map<string, string>();
  const negative = new Set<string>();
  for (const item of [...rows].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  )) {
    const t = trace.get(item.id);
    if (!t || t.version !== version || item.locked || !item.learnable) continue;
    const word = phrase(item.question);
    if (
      t.helpful === false &&
      word &&
      prev.some((x) => x.startsWith("learn:" + word + ":"))
    )
      negative.add(word);
    const old = pairs.get(t.session);
    if (
      old &&
      t.helpful === true &&
      Object.hasOwn(mapping, t.intent) &&
      !t.gap
    ) {
      const v = votes.get(old) || new Map<string, Set<string>>();
      v.set(t.intent, (v.get(t.intent) || new Set<string>()).add(t.session));
      votes.set(old, v);
    }
    pairs.delete(t.session);
    if (
      word &&
      (t.helpful === false || t.intent === "상담 확인") &&
      consult(item.question).intent === "상담 확인"
    )
      pairs.set(t.session, word);
  }

  const sample = [
    ...new Set(
      rows.filter((x) => !x.locked && x.learnable).map((x) => x.question),
    ),
  ];
  const improvements: string[] = [];
  for (const [word, targets] of votes) {
    if (targets.size !== 1) continue;
    const [intent, users] = [...targets][0];
    const entry = "learn:" + word + ":" + intent;
    if (
      users.size < 2 ||
      blocked.includes(entry) ||
      enabled.includes(entry) ||
      enabled.some((x) => x.startsWith("learn:" + word + ":"))
    )
      continue;
    const trial = [...enabled, entry];
    if (guard(trial) && consult(normalize(word, trial)).intent === intent) {
      enabled.push(entry);
      improvements.push(intent + " 새 표현");
    }
  }
  for (const word of negative) {
    const i = enabled.findIndex((x) => x.startsWith("learn:" + word + ":"));
    if (i >= 0) {
      blocked.push(...enabled.splice(i, 1));
      improvements.push("부정 평가 표현 중단");
    }
  }
  for (const [word, , intent] of glossary) {
    if (
      blocked.includes(word) ||
      enabled.includes(word) ||
      !sample.some((q) => q.includes(word) && consult(q).intent === "상담 확인")
    )
      continue;
    const next = [...enabled, word];
    if (consult(normalize(word, next)).intent !== intent || !guard(next))
      continue;
    if (
      sample.some(
        (q) =>
          consult(normalize(q, enabled)).intent !== "상담 확인" &&
          consult(normalize(q, enabled)).intent !==
            consult(normalize(q, next)).intent,
      )
    )
      continue;
    enabled.push(word);
    improvements.push(word);
  }
  const results = sample.map((q) => consult(normalize(q, enabled)));
  const missing = [
    ...new Set(results.filter((a) => a.gap).map((a) => a.intent)),
  ];
  if (
    results.filter((x) => x.intent === "상담 확인").length >= 3 &&
    !blocked.includes("clarify") &&
    !enabled.includes("clarify")
  ) {
    enabled.push("clarify");
    improvements.push("분야 선택 안내");
  }
  if (improvements.length && guard(enabled)) {
    const value = JSON.stringify({ version, day, enabled, prev, blocked });
    await prisma.osSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }
  const stats = rows.map((x) => trace.get(x.id)).filter(Boolean);
  const summary = [
    "응답 평가 · 해결 " +
      stats.filter((x) => x.helpful === true).length +
      "건 / 불일치 " +
      stats.filter((x) => x.helpful === false).length +
      "건 / 정정 " +
      stats.filter((x) => x.corrected).length +
      "건",
    "CS 담당 · 중복 제외 검토 " + sample.length + "건",
    missing.length ? "자료 확인 필요 · " + missing.join(", ") : "",
    improvements.length ? "검증된 표현 반영 · " + improvements.join(", ") : "",
  ]
    .filter(Boolean)
    .join("\n");
  await prisma.osSetting.createMany({
    data: [
      {
        key: "owner-office:cs:review:" + day,
        value: JSON.stringify({ version, prev, enabled, summary }),
      },
    ],
    skipDuplicates: true,
  });
  return summary;
}
