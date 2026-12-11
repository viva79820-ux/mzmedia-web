import type { Metadata } from "next";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { QuickEstimateClient } from "@/components/QuickEstimateClient";
import { parseEstimateRule, type SaleMode } from "@/lib/catalog";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { resolveEstimateTarget, standaloneEstimateCategories } from "@/lib/estimate-target";
import { loadPublishedCatalogEntries } from "@/lib/public-catalog";

export const metadata: Metadata = {
  title: "프로젝트 견적 문의",
  description: "어떤 작업이 필요한지 알려주시면 상담을 준비하겠습니다.",
};

export const dynamic = "force-dynamic";

export default async function EstimatePage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string | string[]; category?: string | string[] }>;
}) {
  const query = await searchParams;
  const service = Array.isArray(query.service) ? query.service[0] : query.service;
  const category = Array.isArray(query.category) ? query.category[0] ?? "" : query.category;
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
  const target = resolveEstimateTarget(service ?? "", options, categoryOptions, category);

  return (
    <CustomerFrame
      title="프로젝트 견적 문의"
      description="어떤 작업이 필요한지 알려주시면 상담을 준비하겠습니다."
      action={{ href: "/guide", label: "이용 방법" }}
    >
      <QuickEstimateClient
        products={options}
        categories={categoryOptions}
        initialProductId={target.kind === "product" ? target.productId : ""}
        initialCategorySlug={target.kind === "category" ? target.categorySlug : ""}
      />
    </CustomerFrame>
  );
}
