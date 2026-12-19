import { healthy } from "@/lib/owner-office";
import { editions } from "@/lib/office-research";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const latest = (await editions())[0];
    const ready = await healthy();
    const published =
      latest?.sections.every((x) => x.items.length > 0) &&
      latest.ideas.length === 4;
    return new Response(null, {
      status: !process.env.CRON_SECRET?.trim()
        ? 503
        : ready
          ? 204
          : published
            ? 200
            : 202,
      headers: {
        ...headers,
        "X-Office-Edition": !latest
          ? "pending"
          : latest.analyzed
            ? "ready"
            : "basic",
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
