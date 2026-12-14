import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  CatalogTextLink,
  CategoryNav,
  SectionTop,
  ServiceCard,
  WorkGrid,
  styles,
} from "@/components/catalog/Catalog";
import { formatPriceLabel } from "@/lib/catalog";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { estimateHref, loadPublishedCatalogEntries, loadPublishedCategory, loadPublishedRoots } from "@/lib/public-catalog";
import { featuredWorkCases } from "@/lib/work-cases";

export const revalidate = 300;

export async function generateStaticParams() {
  await ensureCatalogSeeded();
  const { categories } = await loadPublishedCatalogEntries();
  return categories.map((category) => ({ category: category.slug }));
}

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await loadPublishedCategory(slug);
  if (!category) return { title: "서비스" };
  return {
    title: category.name,
    description: category.description || `${category.name} 서비스 안내`,
  };
}

export default async function ServiceCategoryPage({ params }: Props) {
  const { category: slug } = await params;
  const [category, roots] = await Promise.all([
    loadPublishedCategory(slug),
    loadPublishedRoots(),
  ]);
  if (!category) notFound();

  const group = category.parent?.slug || category.slug;
  const crumbs = [{ href: "/services", label: "서비스" }];
  if (category.parent) {
    crumbs.push({
      href: `/services/${category.parent.slug}`,
      label: category.parent.name,
    });
  }

  return (
    <CatalogShell>
      <CatalogHero
        title={category.name}
        description={category.description}
        crumbs={crumbs}
        actions={
          <CatalogButton href={estimateHref(category.slug)}>이 분야 견적 문의</CatalogButton>
        }
      />
      <CatalogContent>
        <div>
          <CategoryNav categories={roots} active={group} />
          {category.products.length > 0 ? (
            <>
              <SectionTop title="세부 서비스" />
              <div className={styles.tiles}>
                {category.products.map((product) => (
                  <ServiceCard
                    key={product.id}
                    href={`/services/${category.slug}/${product.slug}`}
                    title={product.name}
                    description={product.summary}
                    note={formatPriceLabel(product.startingPrice)}
                  />
                ))}
              </div>
            </>
          ) : category.children.length === 0 ? (
            <p className={styles.panel}>현재 공개된 상품이 없습니다.</p>
          ) : null}
        </div>

        {category.children.map((child) => (
          <section key={child.id}>
            <SectionTop
              title={child.name}
              action={<CatalogTextLink href={`/services/${child.slug}`}>이 분야만 보기</CatalogTextLink>}
            />
            {child.products.length > 0 ? (
              <div className={styles.tiles}>
                {child.products.map((product) => (
                  <ServiceCard
                    key={product.id}
                    href={`/services/${child.slug}/${product.slug}`}
                    title={product.name}
                    description={product.summary}
                    note={formatPriceLabel(product.startingPrice)}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.panel}>현재 공개된 상품이 없습니다.</p>
            )}
          </section>
        ))}

        {category.slug === "web-it" ? (
          <section>
            <SectionTop
              title="대표 작업 사례"
              action={<CatalogTextLink href="/work">전체 사례 보기</CatalogTextLink>}
            />
            <WorkGrid items={featuredWorkCases()} />
          </section>
        ) : null}

        <div className={styles.notice}>
          <div>
            <strong>서비스 선택이 어려우신가요?</strong>
            <p>원하는 결과물을 알려주시면 필요한 작업부터 안내합니다.</p>
          </div>
          <CatalogButton href="/ask" tone="outline">
            AI에게 물어보기
          </CatalogButton>
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
