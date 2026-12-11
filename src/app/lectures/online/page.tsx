import type { Metadata } from "next";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  styles,
} from "@/components/catalog/Catalog";
import { estimateHref } from "@/lib/public-catalog";

export const metadata: Metadata = {
  title: "온라인 강의",
  description: "블로그·SNS·유튜브 실무를 온라인으로 배우는 엠지미디어 강의.",
};

const curriculum = [
  "검색 마케팅 기초와 키워드 설계",
  "블로그 글감·구조·이미지 실습",
  "인스타 콘텐츠 톤과 릴스 기획",
  "유튜브 콘티와 썸네일 원칙",
  "월간 리포트 읽는 법과 개선 루프",
];

export default function OnlineLecturePage() {
  return (
    <CatalogShell>
      <CatalogHero
        title="온라인 강의"
        description="블로그·SNS·유튜브 실무를 온라인으로 학습합니다."
        crumbs={[{ href: "/lectures", label: "강의" }]}
        actions={<CatalogButton href={estimateHref("lectures")}>커리큘럼 문의</CatalogButton>}
      />
      <CatalogContent>
        <div className={styles.split}>
          <figure className={styles.visual}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/lectures/lecture-online.webp" alt="엠지미디어 온라인 강의 소개 이미지" width={1100} height={620} />
          </figure>
          <section className={styles.panel}>
            <h2>커리큘럼 미리보기</h2>
            <ul className={styles.list}>
              {curriculum.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
