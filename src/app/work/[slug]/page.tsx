import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  CatalogTextLink,
  Facts,
  SectionTop,
  WorkGrid,
  styles,
} from "@/components/catalog/Catalog";
import { estimateHref } from "@/lib/public-catalog";
import { workCaseBySlug, workCases } from "@/lib/work-cases";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return workCases.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = workCaseBySlug(slug);
  if (!project) return { title: "작업 사례" };
  return {
    title: project.name,
    description: project.note,
  };
}

export default async function WorkDetailPage({ params }: Props) {
  const { slug } = await params;
  const project = workCaseBySlug(slug);
  if (!project) notFound();
  const others = workCases.filter((item) => item.slug !== project.slug).slice(0, 3);

  return (
    <CatalogShell>
      <CatalogHero
        title={project.name}
        description={project.note}
        crumbs={[{ href: "/work", label: "작업 사례" }]}
      />
      <CatalogContent>
        <div className={styles.split}>
          <figure className={styles.figure}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={project.image} alt={`${project.name} 홈페이지 화면`} />
          </figure>
          <aside className={styles.panel}>
            <h2>프로젝트 정보</h2>
            <Facts
              rows={[
                ["작업 범위", project.work],
                ["공개 사이트", project.host],
              ]}
            />
            <div className={styles.actions}>
              <CatalogButton href={project.href} tone="outline" external>
                사이트 열기
              </CatalogButton>
              <CatalogButton href={estimateHref("web-it")}>비슷한 작업 문의</CatalogButton>
            </div>
          </aside>
        </div>
        <section>
          <SectionTop
            title="다른 작업 사례"
            action={<CatalogTextLink href="/work">목록으로 돌아가기</CatalogTextLink>}
          />
          <WorkGrid items={others} />
        </section>
      </CatalogContent>
    </CatalogShell>
  );
}
