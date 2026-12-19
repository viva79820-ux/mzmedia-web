import { research } from "@/lib/office-research";
import { prisma } from "@/lib/db";
export const maxDuration = 60;
export async function GET(req: Request) {
  const token = process.env.CRON_SECRET?.trim();
  if (!token || req.headers.get("authorization") !== "Bearer " + token)
    return new Response(null, { status: 401 });
  if (new Date().toISOString().slice(0, 10) !== "2026-12-19")
    return new Response(null, { status: 410 });
  const paused = await prisma.osSetting.findUnique({
    where: { key: "owner-office:v1:pause" },
  });
  if (paused?.value !== "on") await research("2026-12-19");
  return new Response(null, { status: 204 });
}
