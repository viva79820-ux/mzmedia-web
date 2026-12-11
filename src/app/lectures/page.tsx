import type { Metadata } from "next";
import Link from "next/link";
import {
  CatalogContent,
  CatalogHero,
  CatalogShell,
  styles,
} from "@/components/catalog/Catalog";

export const metadata: Metadata = {
  title: "강의",
  description: "블로그·SNS·유튜브 마케팅 실무와 오프라인 수강 안내입니다.",
};

const tracks = [
  {
    href: "/lectures/online",
    title: "온라인 강의",
    description: "블로그와 SNS 운영에 바로 적용할 실무 커리큘럼",
    image: "/lectures/lecture-online.webp",
  },
  {
    href: "/lectures/offline",
    title: "오프라인 강의",
    description: "등록한 강의의 총 회차·잔여 회차·수업일 조회",
    image: "/lectures/lecture-offline.webp",
  },
];

export default function LecturesPage() {
  return (
    <CatalogShell>
      <CatalogHero
        title="강의"
        description="블로그·SNS·유튜브 마케팅 실무와 오프라인 수강 안내입니다."
      />
      <CatalogContent>
        <div className={`${styles.tiles} ${styles.two}`}>
          {tracks.map((track) => (
            <Link key={track.href} className={styles.imageCard} href={track.href}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={track.image} alt="" width={1100} height={620} />
              <div className={styles.imageBody}>
                <h3>
                  {track.title}
                  <span aria-hidden="true">↗</span>
                </h3>
                <p>{track.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
