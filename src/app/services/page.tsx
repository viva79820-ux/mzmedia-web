import type { Metadata } from "next";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  CategoryNav,
  ServiceCard,
  styles,
} from "@/components/catalog/Catalog";
import { estimateHref, loadPublishedRootsForBuild } from "@/lib/public-catalog";

export const metadata: Metadata = {
  title: "서비스",
  description:
    "온라인 마케팅, 영상 촬영·편집, 웹·앱·AI 개발, 디자인·인쇄, 유튜브 중계, 장비 렌탈을 한곳에서 확인하세요.",
};

export const revalidate = 300;

export default async function ServicesHubPage() {
  const categories = await loadPublishedRootsForBuild();

  return (
    <CatalogShell>
      <CatalogHero
        title="서비스"
        description="필요한 분야를 선택해 작업 범위와 세부 서비스를 살펴보세요."
        actions={<CatalogButton href={estimateHref()}>견적 문의</CatalogButton>}
      />
      <CatalogContent>
        <div>
          <CategoryNav categories={categories} />
          <div className={styles.tiles}>
            {categories.map((category) => (
              <ServiceCard
                key={category.id}
                href={`/services/${category.slug}`}
                title={category.name}
                description={category.description}
                note="서비스 보기"
              />
            ))}
            <ServiceCard
              href="/rental"
              title="장비 렌탈"
              description="노트북, 모니터, 행사·방송 장비 대여"
              note="서비스 보기"
            />
          </div>
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
