import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
export async function POST(request: Request) {
  const session = (await cookies()).get("mz_cs")?.value;
  const body = await request.json().catch(() => null);
  if (
    !session ||
    !request.headers.get("content-type")?.startsWith("application/json") ||
    typeof body?.helpful !== "boolean" ||
    typeof body.id !== "string" ||
    !/^ask-[a-f0-9-]{36}$/.test(body.id)
  )
    return new Response(null, { status: 400 });
  const key = "cs:trace:" + body.id;
  const row = await prisma.osSetting.findUnique({ where: { key } });
  const item = row ? JSON.parse(row.value) : null;
  if (!row || item.session !== session || typeof item.helpful === "boolean")
    return new Response(null, { status: 409 });
  const changed = await prisma.osSetting.updateMany({
    where: { key, value: row.value },
    data: { value: JSON.stringify({ ...item, helpful: body.helpful }) },
  });
  return new Response(null, { status: changed.count ? 204 : 409 });
}
