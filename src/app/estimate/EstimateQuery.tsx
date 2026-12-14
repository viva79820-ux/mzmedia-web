"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  QuickEstimateClient,
  type EstimateCategoryOption,
  type EstimateProductOption,
} from "@/components/QuickEstimateClient";
import { resolveEstimateTarget } from "@/lib/estimate-target";

type Props = {
  products: EstimateProductOption[];
  categories: EstimateCategoryOption[];
};

function SelectedEstimate(props: Props) {
  const params = useSearchParams();
  const service = params.get("service") ?? "";
  const category = params.get("category");
  const target = resolveEstimateTarget(
    service,
    props.products,
    props.categories,
    category === null ? undefined : category,
  );

  return (
    <QuickEstimateClient
      products={props.products}
      categories={props.categories}
      initialProductId={target.kind === "product" ? target.productId : ""}
      initialCategorySlug={target.kind === "category" ? target.categorySlug : ""}
    />
  );
}

export function EstimateQuery(props: Props) {
  return (
    <Suspense fallback={<QuickEstimateClient products={props.products} categories={props.categories} />}>
      <SelectedEstimate {...props} />
    </Suspense>
  );
}
