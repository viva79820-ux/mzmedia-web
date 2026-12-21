import type { Metadata } from "next";
import Link from "next/link";
import { CustomerHeading } from "@/components/customer/CustomerHeading";

export const metadata: Metadata = {
  title: "둘러보기",
  description: "회사, 작업 사례와 상담 방법을 한곳에서 확인하세요.",
};

const menus = [
  ["/services", "서비스", "마케팅부터 개발·장비 렌탈까지"],
  ["/work", "작업 사례", "공개 프로젝트의 결과물"],
  ["/about", "회사 소개", "엠지미디어가 하는 일과 연락처"],
  ["/guide", "이용 방법", "서비스 선택부터 상담까지"],
] as const;

const lectures = [
  ["/lectures/online", "온라인 강의", "마케팅 기초와 콘텐츠 실습"],
  ["/lectures/offline", "오프라인 강의", "등록한 수강 정보 조회"],
] as const;

export default function ExplorePage() {
  return (
    <>
      <CustomerHeading
        title="둘러보기"
        description="회사, 작업 사례와 상담 방법을 한곳에서 확인하세요."
      />
      <div className="site-shell page-content stack">
        <section className="section-block">
          <h2>찾으시는 메뉴</h2>
          <div className="tile-grid">
            {menus.map(([href, title, text]) => (
              <Link key={href} href={href} className="card">
                <span className="service-arrow" aria-hidden="true">
                  ↗
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </Link>
            ))}
            <a href="tel:01047882336" className="card">
              <span className="service-arrow" aria-hidden="true">
                ↗
              </span>
              <h3>전화 상담</h3>
              <p>010-4788-2336으로 문의</p>
            </a>
          </div>
        </section>
        <section className="section-block">
          <h2>강의</h2>
          <div className="tile-grid two">
            {lectures.map(([href, title, text]) => (
              <Link key={href} href={href} className="card">
                <span className="service-arrow" aria-hidden="true">
                  ↗
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
