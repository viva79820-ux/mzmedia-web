import type { Metadata } from "next";
import { OfflineStudentLookup } from "@/components/OfflineStudentLookup";
import { CatalogContent, CatalogHero, CatalogShell } from "@/components/catalog/Catalog";

export const metadata: Metadata = {
  title: "오프라인 강의",
  description: "등록하신 성함과 전화번호로 엠지미디어 오프라인 수강 정보를 확인합니다.",
};

export default function OfflineLecturePage() {
  return (
    <CatalogShell>
      <CatalogHero
        title="오프라인 수강 정보 조회"
        description="등록하신 성함과 전화번호로 수업 일정을 확인합니다."
        crumbs={[{ href: "/lectures", label: "강의" }]}
      />
      <CatalogContent>
        <OfflineStudentLookup />
      </CatalogContent>
    </CatalogShell>
  );
}
