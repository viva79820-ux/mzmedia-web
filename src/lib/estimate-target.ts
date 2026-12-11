export type EstimateTarget =
  | { kind: "product"; productId: string }
  | { kind: "category"; categorySlug: string }
  | { kind: "none" };

export function resolveEstimateTarget(
  slug: string,
  products: { id: string; slug: string }[],
  categories: { slug: string }[],
): EstimateTarget {
  const value = slug.trim();
  if (!value) return { kind: "none" };
  const productHits = products.filter((product) => product.slug === value);
  if (productHits.length === 1) return { kind: "product", productId: productHits[0].id };
  if (categories.some((category) => category.slug === value)) {
    return { kind: "category", categorySlug: value };
  }
  return { kind: "none" };
}
