import type { Metadata } from "next";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  CategoryNav,
  SectionTop,
  styles,
} from "@/components/catalog/Catalog";
import { estimateHref, loadPublishedRootsForBuild } from "@/lib/public-catalog";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "장비 렌탈",
  description: "노트북, 모니터, 행사 음향, 방송 장비를 일정 확인 후 대여합니다.",
};

export const revalidate = 300;

const equipment = [
  ["노트북", "행사·교육·업무에 필요한 노트북"],
  ["모니터", "업무·전시용 화면 구성"],
  ["행사 음향", "행사에 맞는 음향 장비"],
  ["방송 장비", "중계·촬영에 필요한 방송 장비"],
] as const;

const steps = [
  ["장비와 수량 확인", "필요한 장비와 사용 목적을 정합니다."],
  ["일정과 가용 장비 확인", "희망 날짜를 알려주시면 가능한 장비를 확인합니다."],
  ["조건 확정", "비용과 수령·반납 방식을 상담합니다. 계약과 결제가 되어야 대여가 확정됩니다."],
] as const;

export default async function RentalPage() {
  const categories = await loadPublishedRootsForBuild();

  return (
    <CatalogShell>
      <CatalogHero
        title="장비 렌탈"
        description="노트북·모니터와 행사·방송 장비를 필요한 기간에 맞춰 대여합니다."
        crumbs={[{ href: "/services", label: "서비스" }]}
        actions={<CatalogButton href={estimateHref("rental")}>대여 문의</CatalogButton>}
      />
      <CatalogContent>
        <div>
          <CategoryNav categories={categories} active="rental" />
          <div className={styles.split}>
            <div className={styles.stack}>
              <section>
                <SectionTop title="대여 장비" />
                <div className={`${styles.tiles} ${styles.two}`}>
                  {equipment.map(([title, body]) => (
                    <article key={title} className={styles.panel}>
                      <h3>{title}</h3>
                      <p>{body}</p>
                    </article>
                  ))}
                </div>
              </section>
              <section className={styles.panel}>
                <h2>대여 진행 순서</h2>
                <ol className={styles.steps}>
                  {steps.map(([title, body]) => (
                    <li key={title}>
                      <div>
                        <h3>{title}</h3>
                        <p>{body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
            <aside className={`${styles.panel} ${styles.blue}`}>
              <h2>모든렌탈 장비 목록</h2>
              <p>장비별 정보와 대여 안내는 모든렌탈 상점에서 확인할 수 있습니다.</p>
              <div className={styles.actions}>
                <CatalogButton href={site.rentalShopUrl} external>
                  외부 장비 목록 열기
                </CatalogButton>
              </div>
            </aside>
          </div>
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
