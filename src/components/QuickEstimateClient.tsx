"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  calculateEstimate,
  formatPriceLabel,
  type EstimateRule,
  type EstimateSelection,
  type SaleMode,
} from "@/lib/catalog";

export type EstimateProductOption = {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  saleMode: SaleMode;
  rule: EstimateRule;
};

export type EstimateCategoryOption = {
  slug: string;
  name: string;
};

type Props = {
  products: EstimateProductOption[];
  categories: EstimateCategoryOption[];
  initialProductId?: string;
  initialCategorySlug?: string;
};

const fieldClass = "w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:outline focus:outline-2 focus:outline-accent";

function defaults(rule: EstimateRule): EstimateSelection {
  const selection: EstimateSelection = {};
  for (const option of rule.options) {
    if (option.defaultValue !== undefined) selection[option.id] = option.defaultValue;
  }
  return selection;
}

function serviceValue(productId?: string, categorySlug?: string) {
  if (productId) return `product:${productId}`;
  if (categorySlug) return `category:${categorySlug}`;
  return "";
}

export function QuickEstimateClient({
  products,
  categories,
  initialProductId = "",
  initialCategorySlug = "",
}: Props) {
  const [value, setValue] = useState(() => serviceValue(initialProductId, initialCategorySlug));
  const [selection, setSelection] = useState<EstimateSelection>(() => {
    const product = products.find((item) => item.id === initialProductId);
    return product ? defaults(product.rule) : {};
  });
  const [dueDate, setDueDate] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const product = useMemo(
    () => products.find((item) => value === `product:${item.id}`) ?? null,
    [products, value],
  );
  const category = useMemo(
    () => categories.find((item) => value === `category:${item.slug}`) ?? null,
    [categories, value],
  );
  const result = product ? calculateEstimate(product.rule, product.saleMode, selection) : null;
  const priceLabel = !result || result.consultOnly || result.total === null
    ? "상담 후 확정"
    : formatPriceLabel(result.total);
  const groups = categories.map((item) => ({
    ...item,
    products: products.filter((row) => row.categorySlug === item.slug),
  }));

  function choose(next: string) {
    setValue(next);
    const nextProduct = products.find((item) => next === `product:${item.id}`);
    setSelection(nextProduct ? defaults(nextProduct.rule) : {});
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      companyName: String(form.get("companyName") ?? ""),
      contactName: String(form.get("contactName") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") ?? ""),
      dueDate,
      budgetLabel: String(form.get("budgetLabel") ?? ""),
      message: String(form.get("message") ?? ""),
      privacyAgreed: form.get("privacyAgreed") === "on",
      productId: product?.id,
      categorySlug: category?.slug,
      selection: product ? selection : undefined,
    };
    try {
      const response = await fetch("/api/estimate/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? "접수에 실패했습니다.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
      <div className="rounded-[11px] border border-line bg-white p-6">
        <section>
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">프로젝트 정보</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold text-ink sm:col-span-2">
              서비스를 선택해 주세요
              <select required value={value} onChange={(event) => choose(event.target.value)} className={fieldClass}>
                <option value="">서비스 선택</option>
                <optgroup label="서비스 분야">
                  {categories.map((item) => (
                    <option key={item.slug} value={`category:${item.slug}`}>{item.name}</option>
                  ))}
                </optgroup>
                {groups.filter((group) => group.products.length > 0).map((group) => (
                  <optgroup key={group.slug} label={group.name}>
                    {group.products.map((item) => (
                      <option key={item.id} value={`product:${item.id}`}>{item.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {product?.rule.options.map((option) => (
              <label key={option.id} className="grid gap-1.5 text-sm font-semibold text-ink sm:col-span-2">
                {option.label}
                {option.type === "number" ? (
                  <input
                    type="number"
                    min={option.min}
                    max={option.max}
                    step={option.step ?? 1}
                    value={Number(selection[option.id] ?? 0)}
                    onChange={(event) => setSelection((current) => ({ ...current, [option.id]: Number(event.target.value) }))}
                    className={fieldClass}
                  />
                ) : option.type === "boolean" ? (
                  <input
                    type="checkbox"
                    checked={Boolean(selection[option.id])}
                    onChange={(event) => setSelection((current) => ({ ...current, [option.id]: event.target.checked }))}
                    className="h-4 w-4"
                  />
                ) : (
                  <select
                    value={String(selection[option.id] ?? "")}
                    onChange={(event) => setSelection((current) => ({ ...current, [option.id]: event.target.value }))}
                    className={fieldClass}
                  >
                    {(option.choices ?? []).map((choice) => (
                      <option key={choice.value} value={choice.value}>{choice.label}</option>
                    ))}
                  </select>
                )}
              </label>
            ))}
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              희망 완료일
              <input type="date" name="dueDate" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              예상 예산
              <input name="budgetLabel" placeholder="예산 범위를 적어 주세요" className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-ink sm:col-span-2">
              요청 사항
              <textarea required name="message" rows={4} placeholder="필요한 결과물과 참고 링크를 적어 주세요." className={fieldClass} />
            </label>
          </div>
        </section>
        <section className="mt-8">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">연락처</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              회사 또는 고객 이름
              <input required name="companyName" placeholder="회사명 또는 이름" className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              담당자 이름
              <input required name="contactName" placeholder="담당자 이름" className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              전화번호
              <input required name="phone" type="tel" placeholder="연락받을 전화번호" className={fieldClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-ink">
              이메일
              <input required name="email" type="email" placeholder="연락받을 이메일" className={fieldClass} />
            </label>
          </div>
        </section>
        <label className="mt-5 flex items-start gap-2 text-sm text-ink-soft">
          <input required name="privacyAgreed" type="checkbox" className="mt-1" />
          <span>개인정보 수집·이용에 동의합니다. <Link href="/privacy" className="font-semibold text-accent">처리방침</Link></span>
        </label>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {submitted ? (
            <p role="status" className="text-sm font-semibold text-ink">문의가 접수되었습니다. 확인 후 연락드리겠습니다.</p>
          ) : (
            <button type="submit" disabled={loading} className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white disabled:opacity-60">
              {loading ? "접수 중" : "견적 문의 보내기"}
            </button>
          )}
        </div>
        {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
      </div>
      <aside className="rounded-[11px] border border-[#d8e4f6] bg-[#edf3fc] p-6">
        <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">문의 요약</h2>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-muted">서비스</dt>
            <dd className="mt-1 font-semibold text-ink">{product?.name ?? category?.name ?? "미선택"}</dd>
          </div>
          <div>
            <dt className="text-muted">희망 일정</dt>
            <dd className="mt-1 font-semibold text-ink">{dueDate || "미입력"}</dd>
          </div>
          <div>
            <dt className="text-muted">예상 견적</dt>
            <dd className="mt-1 font-semibold text-ink">{priceLabel}</dd>
          </div>
          {product ? (
            <div>
              <dt className="text-muted">예상 기간</dt>
              <dd className="mt-1 font-semibold text-ink">{result?.durationLabel || "상담 후 확정"}</dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-4 text-sm leading-6 text-ink-soft">작업 범위와 일정을 확인한 뒤 최종 견적을 안내합니다.</p>
      </aside>
    </form>
  );
}
