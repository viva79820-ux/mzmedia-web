import type { Metadata } from "next";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { parseEstimateRule, type SaleMode } from "@/lib/catalog";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { EstimateQuery } from "@/app/estimate/EstimateQuery";
import { standaloneEstimateCategories } from "@/lib/estimate-target";
import { loadPublishedCatalogEntries } from "@/lib/public-catalog";

export const metadata: Metadata = {
  title: "프로젝트 견적 문의",
  description: "어떤 작업이 필요한지 알려주시면 상담을 준비하겠습니다.",
};

export const revalidate = 300;

export default async function EstimatePage() {
  await ensureCatalogSeeded();
  const { products, categories } = await loadPublishedCatalogEntries();
  const options = products.map((product) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    categorySlug: product.category.slug,
    categoryName: product.category.name,
    saleMode: product.saleMode as SaleMode,
    rule: parseEstimateRule(product.estimateRule),
  }));
  const categoryOptions = categories.map((category) => ({
    slug: category.slug,
    name: category.name,
  }));
  for (const item of standaloneEstimateCategories) {
    if (!categoryOptions.some((category) => category.slug === item.slug)) categoryOptions.push(item);
  }

  return (
    <CustomerFrame
      title="프로젝트 견적 문의"
      description="어떤 작업이 필요한지 알려주시면 상담을 준비하겠습니다."
      action={{ href: "/guide", label: "이용 방법" }}
    >
      <EstimateQuery products={options} categories={categoryOptions} />
    </CustomerFrame>
  );
}
