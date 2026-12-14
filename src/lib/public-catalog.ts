import { cache } from "react";
import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { prisma } from "@/lib/db";

const order = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

export function estimateHref(service?: string, category?: string) {
  if (!service) return "/estimate";
  const query = new URLSearchParams({ service });
  if (category !== undefined) query.set("category", category);
  return `/estimate?${query}`;
}

const prepareCatalog = cache(ensureCatalogSeeded);

type CategoryParent = { parentId: string | null };

function findPublishedParent(id: string) {
  return prisma.serviceCategory.findUnique({
    where: { id, published: true },
    select: { parentId: true },
  });
}

// A category nested under an unpublished category is not publicly navigable.
export async function hasPublishedAncestors(
  parentId: string | null,
  categoryId: string,
  findParent: (id: string) => CategoryParent | null | Promise<CategoryParent | null> = findPublishedParent,
) {
  const visited = new Set([categoryId]);
  while (parentId) {
    if (visited.has(parentId)) return false;
    visited.add(parentId);
    const ancestor = await findParent(parentId);
    if (!ancestor) return false;
    parentId = ancestor.parentId;
  }
  return true;
}

export async function loadPublishedCatalogEntries() {
  const candidates = await prisma.serviceCategory.findMany({
    where: { published: true },
    orderBy: order,
    select: { id: true, parentId: true, slug: true, name: true, updatedAt: true },
  });
  const byId = new Map(candidates.map((category) => [category.id, category]));
  const visible = await Promise.all(candidates.map((category) =>
    hasPublishedAncestors(category.parentId, category.id, (id) => byId.get(id) ?? null),
  ));
  const categories = candidates.filter((_, index) => visible[index]);
  const products = await prisma.serviceProduct.findMany({
    where: { published: true, categoryId: { in: categories.map((category) => category.id) } },
    orderBy: order,
    select: {
      id: true,
      slug: true,
      name: true,
      saleMode: true,
      estimateRule: true,
      updatedAt: true,
      category: { select: { slug: true, name: true } },
    },
  });
  return { categories, products };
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

/** Build-time catalog read. Missing DATABASE_URL or a failed query yields an empty catalog so ISR can fill pages on the first request. */
export async function loadPublishedCatalogForBuild() {
  try {
    await ensureCatalogSeeded();
    return await loadPublishedCatalogEntries();
  } catch {
    return { categories: [], products: [] };
  }
}

export async function loadPublishedRootsForBuild() {
  try {
    return await loadPublishedRoots();
  } catch {
    return [];
  }
}

export async function loadRelatedProducts(categoryId: string, productId: string) {
  return prisma.serviceProduct.findMany({
    where: { categoryId, published: true, id: { not: productId } },
    orderBy: order,
    take: 3,
    include: { category: { select: { slug: true } } },
  });
}
