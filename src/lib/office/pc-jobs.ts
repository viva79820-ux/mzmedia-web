import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { pmBetaSource } from "@/lib/office/pm-beta";

const prefix = "os_pc_pm_job:";
export const pmNode = "DESKTOP-TGRT0CF";
const leaseMs = 30 * 60_000;

type PcJob = {
  id: string;
  prompt: string;
  status: "queued" | "running" | "review";
  queuedAt: string;
  claimedAt?: string;
  lease?: string;
  result?: string;
};

const parse = (value: string) => JSON.parse(value) as PcJob;

export function isPmDriveCommand(prompt: string) {
  return /KSERS/i.test(prompt) && /오프닝/.test(prompt) && /작업\s*지시서/.test(prompt) &&
    /만들|작성|정리/.test(prompt) && !/삭제|발송|전송|납품|계약 확정|수금 완료/.test(prompt);
}

export async function queuePmJob(staffId: string, prompt: string): Promise<PcJob> {
  const key = prefix + staffId;
  const job: PcJob = { id: randomUUID(), prompt, status: "queued", queuedAt: new Date().toISOString() };
  const row = await prisma.osSetting.upsert({
    where: { key }, update: {}, create: { key, value: JSON.stringify(job) },
  });
  const previous = parse(row.value);
  if (previous.status !== "review") return previous;
  const saved = await prisma.osSetting.updateMany({ where: { key, value: row.value }, data: { value: JSON.stringify(job) } });
  return saved.count ? job : parse((await prisma.osSetting.findUniqueOrThrow({ where: { key } })).value);
}

export async function latestPmJob(staffId: string) {
  const row = await prisma.osSetting.findUnique({ where: { key: prefix + staffId } });
  if (!row) return null;
  const job = parse(row.value);
  return { id: job.id, prompt: job.prompt, status: job.status, result: job.result };
}

export async function claimPmJob() {
  const rows = await prisma.osSetting.findMany({ where: { key: { startsWith: prefix } }, orderBy: { updatedAt: "asc" } });
  for (const row of rows) {
    const job = parse(row.value);
    if (job.status !== "queued" &&
        !(job.status === "running" && Date.now() - Date.parse(job.claimedAt ?? "") > leaseMs)) continue;
    const next: PcJob = { ...job, status: "running", claimedAt: new Date().toISOString(), lease: randomUUID() };
    const saved = await prisma.osSetting.updateMany({ where: { key: row.key, value: row.value }, data: { value: JSON.stringify(next) } });
    if (saved.count) return { id: job.id, kind: "ksers-pm-draft", source: pmBetaSource, lease: next.lease };
  }
  return null;
}

export async function returnPmJob(id: string, lease: string, fileId: string) {
  const rows = await prisma.osSetting.findMany({ where: { key: { startsWith: prefix }, value: { contains: id } } });
  const row = rows.find(item => parse(item.value).id === id);
  if (!row) return false;
  const job = parse(row.value);
  const result = "https://drive.google.com/open?id=" + fileId;
  if (job.status === "review") return job.result === result;
  if (job.status !== "running" || job.lease !== lease ||
      Date.now() - Date.parse(job.claimedAt ?? "") > leaseMs) return false;
  const next: PcJob = { ...job, status: "review", lease: undefined, result };
  const saved = await prisma.osSetting.updateMany({ where: { key: row.key, value: row.value }, data: { value: JSON.stringify(next) } });
  return saved.count === 1;
}
