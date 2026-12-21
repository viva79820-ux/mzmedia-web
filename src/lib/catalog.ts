export type SaleMode = "FIXED" | "AUTO" | "CONSULT";

export const SALE_MODE_LABEL: Record<SaleMode, string> = {
  FIXED: "정찰제",
  AUTO: "자동견적",
  CONSULT: "상담견적",
};

export type EstimateOptionChoice = {
  label: string;
  value: string;
  priceAdd?: number;
  multiplier?: number;
  durationHint?: string;
};

export type EstimateOption = {
  id: string;
  label: string;
  type: "number" | "select" | "boolean";
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number | string | boolean;
  choices?: EstimateOptionChoice[];
  priceAdd?: number;
  pricePerUnit?: number;
};

export type EstimateRule = {
  basePrice: number | null;
  vatIncluded: boolean;
  durationLabel: string | null;
  options: EstimateOption[];
};

export type FaqItem = { q: string; a: string };

export function emptyEstimateRule(): EstimateRule {
  return {
    basePrice: null,
    vatIncluded: true,
    durationLabel: null,
    options: [],
  };
}

export function parseEstimateRule(value: unknown): EstimateRule {
  if (!value || typeof value !== "object") return emptyEstimateRule();
  const raw = value as Record<string, unknown>;
  const options = Array.isArray(raw.options) ? (raw.options as EstimateOption[]) : [];
  return {
    basePrice:
      typeof raw.basePrice === "number"
        ? raw.basePrice
        : raw.basePrice === null
          ? null
          : null,
    vatIncluded: Boolean(raw.vatIncluded ?? true),
    durationLabel:
      typeof raw.durationLabel === "string" ? raw.durationLabel : null,
    options,
  };
}

export function parseStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function parseFaqItems(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      if (typeof row.q !== "string" || typeof row.a !== "string") return null;
      return { q: row.q, a: row.a };
    })
    .filter((item): item is FaqItem => item !== null);
}

export function formatPriceLabel(price: number | null | undefined) {
  if (price === null || price === undefined) return "상담 후 확정";
  return `${price.toLocaleString("ko-KR")}원~`;
}

export type EstimateResult = {
  ok: boolean;
  consultOnly: boolean;
  basePrice: number | null;
  total: number | null;
  vatIncluded: boolean;
  durationLabel: string | null;
  lines: { label: string; value: string; amount: number | null }[];
  note: string;
};
