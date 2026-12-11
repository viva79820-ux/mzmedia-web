import { cache } from "react";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { prisma } from "@/lib/db";

const order = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

export function estimateHref(service?: string) {
  if (!service) return "/estimate";
  return `/estimate?service=${encodeURIComponent(service)}`;
}

const prepareCatalog = cache(ensureCatalogSeeded);

// A category nested under an unpublished category is not publicly navigable.
async function hasPublishedAncestors(parentId: string | null, categoryId: string) {
  const visited = new Set([categoryId]);
  while (parentId) {
    if (visited.has(parentId)) return false;
    visited.add(parentId);
    const ancestor = await prisma.serviceCategory.findUnique({
      where: { id: parentId, published: true },
      select: { parentId: true },
    });
    if (!ancestor) return false;
    parentId = ancestor.parentId;
  }
  return true;
}

export async function loadPublishedRoots() {
  await prepareCatalog();
  return prisma.serviceCategory.findMany({
    where: { published: true, parentId: null },
    orderBy: order,
    select: { id: true, slug: true, name: true, description: true },
  });
}

export const loadPublishedCategory = cache(async (slug: string) => {
  await prepareCatalog();
  const category = await prisma.serviceCategory.findUnique({
    where: { slug, published: true },
    include: {
      parent: { select: { slug: true, name: true } },
      products: { where: { published: true }, orderBy: order },
      children: {
        where: { published: true },
        orderBy: order,
        include: {
          products: { where: { published: true }, orderBy: order },
        },
      },
    },
  });
  return category && await hasPublishedAncestors(category.parentId, category.id) ? category : null;
});

export const loadPublishedProduct = cache(async (categorySlug: string, slug: string) => {
  await prepareCatalog();
  const product = await prisma.serviceProduct.findFirst({
    where: {
      slug,
      published: true,
      category: { slug: categorySlug, published: true },
    },
    include: { category: true },
  });
  return product && await hasPublishedAncestors(product.category.parentId, product.categoryId)
    ? product
    : null;
});

export async function loadRelatedProducts(categoryId: string, productId: string) {
  return prisma.serviceProduct.findMany({
    where: { categoryId, published: true, id: { not: productId } },
    orderBy: order,
    take: 3,
    include: { category: { select: { slug: true } } },
  });
}
