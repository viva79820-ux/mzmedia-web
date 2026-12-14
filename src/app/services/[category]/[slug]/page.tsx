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
  ServiceCard,
  styles,
} from "@/components/catalog/Catalog";
import {
  SALE_MODE_LABEL,
  formatPriceLabel,
  parseFaqItems,
  parseStringList,
  type SaleMode,
} from "@/lib/catalog";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import {
  estimateHref,
  loadPublishedCatalogEntries,
  loadPublishedProduct,
  loadRelatedProducts,
} from "@/lib/public-catalog";

export const revalidate = 300;

export async function generateStaticParams() {
  await ensureCatalogSeeded();
  const { products } = await loadPublishedCatalogEntries();
  return products.map((product) => ({
    category: product.category.slug,
    slug: product.slug,
  }));
}

type Props = { params: Promise<{ category: string; slug: string }> };

const preparation: Record<string, string[]> = {
  "online-marketing": ["운영 중인 채널 주소", "소개하고 싶은 상품 또는 서비스", "희망 운영 기간과 목표"],
  video: ["촬영 날짜와 장소", "원하는 납품 형태와 길이", "참고 영상 또는 기존 원본"],
  "personal-event": ["행사 날짜와 장소", "원하는 촬영 시간대", "사진·영상 납품 형태"],
  "web-it": ["현재 사이트 주소 또는 참고 사이트", "필요한 페이지와 기능", "희망 공개 일정"],
  "design-print": ["사용처와 필요한 규격", "문구, 로고, 사진 등 기존 자료", "참고 디자인과 희망 납기"],
  "youtube-live": ["행사 일정과 장소", "송출 채널과 중계 시간", "현장 장비 및 인터넷 환경"],
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: categorySlug, slug } = await params;
  const product = await loadPublishedProduct(categorySlug, slug);
  if (!product) return { title: "서비스" };
  return {
    title: product.metaTitle || product.name,
    description: product.metaDescription || product.summary,
    openGraph: {
      title: product.metaTitle || product.name,
      description: product.metaDescription || product.summary,
      url: `/services/${encodeURIComponent(product.category.slug)}/${encodeURIComponent(product.slug)}`,
      images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined,
    },
  };
}

export default async function ServiceProductPage({ params }: Props) {
  const { category: categorySlug, slug } = await params;
  const product = await loadPublishedProduct(categorySlug, slug);
  if (!product) notFound();

  const related = await loadRelatedProducts(product.categoryId, product.id);
  const scopeItems = parseStringList(product.scopeItems);
  const clientMaterials = parseStringList(product.clientMaterials);
  const processSteps = parseStringList(product.processSteps);
  const faqItems = parseFaqItems(product.faqItems);
  const mode = product.saleMode as SaleMode;
  const materials = clientMaterials.length
    ? clientMaterials
    : preparation[product.category.slug] || ["작업 목적", "참고 자료", "희망 일정"];

  return (
    <CatalogShell>
      <CatalogHero
        title={product.name}
        description={product.summary}
        crumbs={[
          { href: "/services", label: "서비스" },
          { href: `/services/${product.category.slug}`, label: product.category.name },
        ]}
      />
      <CatalogContent>
        <div className={styles.split}>
          <div className={styles.stack}>
            {product.thumbnailUrl ? (
              <figure className={styles.visual}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Catalog thumbnails can use any image host. */}
                <img src={product.thumbnailUrl} alt={`${product.name} 상품 이미지`} />
              </figure>
            ) : null}
            <div className={styles.range}>
              <h2>작업 범위</h2>
              <p>{product.description || product.summary}</p>
            </div>
            {scopeItems.length > 0 ? (
              <ul className={styles.list}>
                {scopeItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            <section className={styles.block}>
              <h2>미리 준비하면 좋은 자료</h2>
              <ul className={styles.list}>
                {materials.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
            <section className={styles.block}>
              <h2>진행 순서</h2>
              {processSteps.length > 0 ? (
                <ol className={styles.list}>
                  {processSteps.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              ) : (
                <p>
                  요청 사항을 확인한 뒤 작업 범위와 일정을 협의합니다. 제작과 검수 방법은 상담에서 함께 정합니다.
                </p>
              )}
            </section>
            {product.revisionCount ? (
              <section className={styles.block}>
                <h2>기본 수정 횟수</h2>
                <p>{product.revisionCount}</p>
              </section>
            ) : null}
            {faqItems.length > 0 ? (
              <section className={styles.block}>
                <h2>자주 묻는 질문</h2>
                {faqItems.map((item) => (
                  <div key={item.q}>
                    <h3>{item.q}</h3>
                    <p>{item.a}</p>
                  </div>
                ))}
              </section>
            ) : null}
          </div>
          <aside className={`${styles.panel} ${styles.blue}`}>
            <h2>견적 안내</h2>
            <Facts
              rows={[
                ["예상 비용", formatPriceLabel(product.startingPrice)],
                ["제작 기간", product.durationLabel || "상담 후 확정"],
                ["상담 방식", SALE_MODE_LABEL[mode]],
              ]}
            />
            <p className={styles.quiet}>작업 조건에 따른 최종 금액과 일정은 상담에서 안내합니다.</p>
            <div className={styles.actions}>
              <CatalogButton href={estimateHref(product.slug, product.category.slug)}>
                이 서비스 견적 문의
              </CatalogButton>
            </div>
          </aside>
        </div>
        {related.length > 0 ? (
          <section>
            <SectionTop
              title="같이 보는 서비스"
              action={
                <CatalogTextLink href={`/services/${product.category.slug}`}>
                  목록으로 돌아가기
                </CatalogTextLink>
              }
            />
            <div className={styles.tiles}>
              {related.map((item) => (
                <ServiceCard
                  key={item.id}
                  href={`/services/${item.category.slug}/${item.slug}`}
                  title={item.name}
                  description={item.summary}
                  note={formatPriceLabel(item.startingPrice)}
                />
              ))}
            </div>
          </section>
        ) : null}
      </CatalogContent>
    </CatalogShell>
  );
}
