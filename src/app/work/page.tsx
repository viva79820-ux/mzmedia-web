import type { Metadata } from "next";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  WorkGrid,
} from "@/components/catalog/Catalog";
import { estimateHref } from "@/lib/public-catalog";
import { workCases } from "@/lib/work-cases";

export const metadata: Metadata = {
  title: "작업 사례",
  description: "엠지미디어가 제작한 홈페이지·앱과 랜딩페이지입니다.",
};

export default function WorkPage() {
  return (
    <CatalogShell>
      <CatalogHero
        title="작업 사례"
        description="엠지미디어가 제작한 홈페이지·앱과 랜딩페이지를 살펴보세요."
        actions={
          <CatalogButton href={estimateHref()} tone="outline">
            프로젝트 견적 문의
          </CatalogButton>
        }
      />
      <CatalogContent>
        <WorkGrid items={workCases} />
      </CatalogContent>
    </CatalogShell>
  );
}
