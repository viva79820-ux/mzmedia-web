import type { Metadata } from "next";
import Link from "next/link";
import { CustomerHeading } from "@/components/customer/CustomerHeading";

export const metadata: Metadata = {
  title: "이용 방법",
  description: "서비스 선택부터 전화 상담, 상담 확정까지 엠지미디어 이용 흐름을 안내합니다.",
};

const steps = [
  ["서비스 선택", "온라인마케팅, 영상·촬영, 홈페이지·IT, 디자인·인쇄 중 필요한 상품을 고릅니다."],
  ["전화 상담", "010-4788-2336으로 전화해 필요한 작업과 일정을 알려 주세요."],
  ["상담·확정", "엠지미디어가 내용을 확인한 뒤 최종 범위와 일정을 함께 맞춥니다."],
] as const;

export default function GuidePage() {
  return (
    <>
      <CustomerHeading
        title="이용 방법"
        description="서비스를 고르는 순간부터 상담까지의 순서입니다."
      />
      <div className="site-shell page-content">
        <div className="split">
          <section className="panel">
            <h2>의뢰하는 순서</h2>
            <ol className="steps-list">
              {steps.map(([title, text]) => (
                <li key={title}>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <aside className="panel blue">
            <h2>상담 전에</h2>
            <p>참고 링크와 희망 일정을 준비해 두시면 필요한 작업 범위를 함께 정하기 쉽습니다.</p>
            <div className="actions">
              <Link href="/services" className="button button-primary">
                서비스 둘러보기
              </Link>
              <a href="tel:01047882336" className="button button-outline">
                전화 상담
              </a>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
