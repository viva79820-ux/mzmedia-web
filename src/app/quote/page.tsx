import type { Metadata } from "next";
import Link from "next/link";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { QuoteForm } from "@/components/QuoteForm";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "견적 안내",
  description: "운영 대행, 단건 제작, 강의에 필요한 작업과 상담 방법을 안내합니다.",
};

const guides = [
  ["운영 대행", "운영 중인 채널과 필요한 업무를 확인합니다."],
  ["단건 제작", "원하는 결과물과 납기, 참고 자료를 확인합니다."],
  ["강의", "수강 목적과 관심 주제를 바탕으로 상담합니다."],
];

export default function QuotePage() {
  return (
    <CustomerFrame
      title="견적 안내"
      description="운영 대행, 단건 제작, 강의에 필요한 작업과 상담 방법을 안내합니다."
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
        <section className="rounded-[11px] border border-line bg-white p-6">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">상담 요청</h2>
          <div className="mt-4">
            <QuoteForm />
          </div>
        </section>
        <div className="grid gap-4">
          <aside className="rounded-[11px] border border-line bg-paper p-6">
            <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">상담 유형</h2>
            <div className="mt-4 grid gap-4">
              {guides.map(([title, body]) => (
                <article key={title}>
                  <h3 className="text-lg font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-ink-soft">{body}</p>
                </article>
              ))}
            </div>
          </aside>
          <aside className="rounded-[11px] border border-line bg-white p-6">
            <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">직접 연락</h2>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              <a href={`tel:${site.phone}`} className="font-semibold text-ink">{site.phone}</a>
              <br />
              <a href={`mailto:${site.email}`} className="font-semibold text-ink">{site.email}</a>
            </p>
            <Link href="/estimate" className="mt-4 inline-flex min-h-11 items-center rounded-md border border-[#d4dfe8] px-4 text-sm font-semibold text-accent">
              세부 서비스로 견적 문의
            </Link>
          </aside>
        </div>
      </div>
    </CustomerFrame>
  );
}
