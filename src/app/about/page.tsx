import type { Metadata } from "next";
import Image from "next/image";
import { CustomerHeading } from "@/components/customer/CustomerHeading";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "회사 소개",
  description: "기획부터 제작과 운영까지, 엠지미디어가 브랜드에 필요한 일을 함께합니다.",
};

const values = [
  ["로컬 감각", "지역과 업종의 특성을 살피며 브랜드에 맞는 방향을 찾습니다."],
  ["실행 중심", "필요한 작업을 정하고 실제 콘텐츠와 운영으로 이어갑니다."],
  ["솔직한 리포트", "진행 결과와 개선할 점을 이해하기 쉽게 공유합니다."],
] as const;

export default function AboutPage() {
  return (
    <>
      <CustomerHeading
        title="회사 소개"
        description="기획부터 제작과 운영까지, 브랜드에 필요한 일을 함께합니다."
        action={{ href: "/work", label: "작업 사례 보기" }}
      />
      <div className="site-shell page-content stack">
        <div className="hero-photo-grid">
          <div className="panel soft">
            <h2>엠지미디어</h2>
            <p>
              기업의 온라인 홍보를 위한 콘텐츠를 기획하고 제작합니다. 온라인 마케팅, 영상, 디자인,
              웹·앱 개발에서 필요한 작업을 상담할 수 있습니다.
            </p>
            <dl className="facts">
              <div>
                <dt>회사</dt>
                <dd>{site.nameKo}</dd>
              </div>
              <div>
                <dt>대표</dt>
                <dd>{site.representative}</dd>
              </div>
              <div>
                <dt>주소</dt>
                <dd>{site.address}</dd>
              </div>
              <div>
                <dt>이메일</dt>
                <dd>
                  <a href={`mailto:${site.email}`}>{site.email}</a>
                </dd>
              </div>
              <div>
                <dt>연락처</dt>
                <dd>
                  <a href={`tel:${site.phone}`}>{site.phone}</a>
                </dd>
              </div>
            </dl>
          </div>
          <Image
            src="/images/studio-hero-v2.webp"
            alt="카메라와 모니터가 놓인 작업실"
            width={1536}
            height={1024}
          />
        </div>
        <section className="section-block">
          <h2>일하는 기준</h2>
          <div className="tile-grid">
            {values.map(([title, text]) => (
              <article key={title} className="panel">
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
