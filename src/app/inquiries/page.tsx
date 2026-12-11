import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { InquiryComposer } from "@/components/home/InquiryComposer";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "1:1 문의",
  description: "작업에 대해 궁금한 점을 남기면 마이페이지에서 답변을 확인할 수 있습니다.",
};

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ question?: string }>;
}) {
  const query = await searchParams;
  const question = Array.isArray(query.question) ? query.question[0] ?? "" : query.question ?? "";
  const trimmed = question.trim().slice(0, 1200);
  const next = `/inquiries${trimmed ? `?question=${encodeURIComponent(trimmed)}` : ""}`;
  const user = await getSessionUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(next)}`);

  return (
    <CustomerFrame
      title="1:1 문의"
      description="작업에 대해 궁금한 점을 남기면 마이페이지에서 답변을 확인할 수 있습니다."
      action={{ href: "/mypage", label: "마이페이지" }}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
        <section className="rounded-[11px] border border-line bg-white p-6">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">문의 작성</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{user.name}님, 접수한 문의는 마이페이지에서 확인할 수 있습니다.</p>
          <InquiryComposer question={trimmed} />
        </section>
        <aside className="rounded-[11px] border border-line bg-paper p-6">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">문의 접수 후</h2>
          <p className="mt-3 text-sm leading-6 text-ink-soft">
            접수한 문의와 답변은 마이페이지에서 볼 수 있습니다. 서비스별 예상 범위를 먼저 보고 싶다면 견적 문의를 이용하세요.
          </p>
          <Link href="/estimate" className="mt-4 inline-flex min-h-11 items-center rounded-md border border-[#d4dfe8] px-4 text-sm font-semibold text-accent">
            견적 문의
          </Link>
        </aside>
      </div>
    </CustomerFrame>
  );
}
