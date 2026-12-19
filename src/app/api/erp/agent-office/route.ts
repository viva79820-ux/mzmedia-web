import { getSessionStaff } from "@/lib/staff-auth";
import { command, overview } from "@/lib/owner-office";
export const maxDuration = 60;
const fail = (status: number) => Response.json({ ok: false }, { status });
export async function GET() {
  const user = await getSessionStaff();
  if (user?.role !== "SUPER_ADMIN") return fail(403);
  return Response.json(await overview(user.id), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(req: Request) {
  const user = await getSessionStaff();
  if (
    user?.role !== "SUPER_ADMIN" ||
    req.headers.get("origin") !==
      new URL(req.url).protocol + "//" + req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return fail(403);
  const body = await req.json().catch(() => null);
  if (!body || !(await command(user.id, body))) return fail(409);
  return Response.json({ ok: true });
}
