export type EstimateTarget =
  | { kind: "product"; productId: string }
  | { kind: "category"; categorySlug: string }
  | { kind: "none" };

export const standaloneEstimateCategories = [
  { slug: "rental", name: "장비 렌탈" },
  { slug: "lectures", name: "온라인·오프라인 강의" },
];

export function resolveEstimateTarget(
  slug: string,
  products: { id: string; slug: string; categorySlug: string }[],
  categories: { slug: string }[],
  categorySlug?: string,
): EstimateTarget {
  const value = slug.trim();
  if (!value) return { kind: "none" };
  const productHits = products.filter((product) =>
    product.slug === value &&
    (categorySlug === undefined || product.categorySlug === categorySlug.trim()),
  );
  if (productHits.length === 1) return { kind: "product", productId: productHits[0].id };
  if (categorySlug === undefined && categories.some((category) => category.slug === value)) {
    return { kind: "category", categorySlug: value };
  }
  return { kind: "none" };
}
