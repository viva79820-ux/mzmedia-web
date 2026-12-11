import { ensureCatalogSeeded } from "@/lib/catalog-db";
import { prisma } from "@/lib/db";

const order = [{ sortOrder: "asc" as const }, { name: "asc" as const }];

export function estimateHref(service?: string) {
  if (!service) return "/estimate";
  return `/estimate?service=${encodeURIComponent(service)}`;
}

export async function loadPublishedRoots() {
  await ensureCatalogSeeded();
  return prisma.serviceCategory.findMany({
    where: { published: true, parentId: null },
    orderBy: order,
    select: { id: true, slug: true, name: true, description: true },
  });
}

export async function loadPublishedCategory(slug: string) {
  await ensureCatalogSeeded();
  return prisma.serviceCategory.findUnique({
    where: { slug },
    include: {
      parent: { select: { slug: true, name: true, published: true } },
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
}

export async function loadPublishedProduct(categorySlug: string, slug: string) {
  await ensureCatalogSeeded();
  return prisma.serviceProduct.findFirst({
    where: {
      slug,
      published: true,
      category: { slug: categorySlug, published: true },
    },
    include: {
      category: {
        include: { parent: { select: { slug: true, name: true } } },
      },
    },
  });
}

export async function loadRelatedProducts(categoryId: string, productId: string) {
  return prisma.serviceProduct.findMany({
    where: { categoryId, published: true, id: { not: productId } },
    orderBy: order,
    take: 3,
    include: { category: { select: { slug: true } } },
  });
}
