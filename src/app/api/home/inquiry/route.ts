import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { inquiryStatus, listMyInquiries } from "@/lib/home/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function customerView(row: Awaited<ReturnType<typeof listMyInquiries>>[number]) {
  return {
    id: row.id,
    companyName: row.companyName,
    question: row.question,
    message: row.message,
    reply: row.reply,
    status: inquiryStatus(row),
    createdAt: row.createdAt,
    repliedAt: row.repliedAt,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "회원가입 후 이용할 수 있습니다." }, { status: 401 });
  const rows = await listMyInquiries(user.id);
  return NextResponse.json({ inquiries: rows.map(customerView) });
}
