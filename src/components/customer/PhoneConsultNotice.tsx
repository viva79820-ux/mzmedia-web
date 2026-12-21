import { site } from "@/lib/site";

const phoneHref = "tel:01047882336";

export function PhoneConsultNotice() {
  return (
    <section className="rounded-[11px] border border-line bg-white p-6">
      <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">
        전화 상담
      </h2>
      <p className="mt-3 text-sm leading-6 text-ink-soft">
        고객 문의는 전화 상담으로 받습니다. 아래 번호로 연락해 주세요.
      </p>
      <p className="mt-4 text-lg font-semibold text-ink">
        <a href={phoneHref}>{site.phone}</a>
      </p>
      <a href={phoneHref} className="button button-primary mt-5">
        전화 상담
      </a>
    </section>
  );
}
