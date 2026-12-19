import { runOffice } from "@/lib/owner-office";
export const maxDuration = 60;
export async function GET(req: Request) {
  const token = process.env.CRON_SECRET?.trim();
  if (!token || req.headers.get("authorization") !== "Bearer " + token)
    return Response.json({ ok: false }, { status: 401 });
  return Response.json({ status: await runOffice() });
}
