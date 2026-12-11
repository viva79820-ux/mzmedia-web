"use client";

import { useState } from "react";
import Link from "next/link";

const services = [
  ["management", "운영 대행"],
  ["production", "단건 제작"],
  ["education", "강의"],
] as const;

const fieldClass = "w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:outline focus:outline-2 focus:outline-accent";

export function QuoteForm() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const category = String(form.get("category") ?? "");
    const label = services.find(([id]) => id === category)?.[1] ?? "";
    const message = String(form.get("message") ?? "").trim();
    try {
      const response = await fetch("/api/estimate/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: name,
          contactName: name,
          phone: String(form.get("phone") ?? ""),
          email: String(form.get("email") ?? ""),
          message: label ? `[문의 유형] ${label}\n${message}` : message,
          privacyAgreed: form.get("privacyAgreed") === "on",
        }),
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
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold text-ink">
          성함
          <input required name="name" placeholder="상담받을 분의 이름" className={fieldClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-ink">
          전화번호
          <input required name="phone" type="tel" placeholder="연락받을 전화번호" className={fieldClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-ink">
          이메일
          <input required name="email" type="email" placeholder="연락받을 이메일" className={fieldClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-ink">
          문의 유형
          <select required name="category" defaultValue="" className={fieldClass}>
            <option value="" disabled>선택해 주세요</option>
            {services.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-ink sm:col-span-2">
          문의 내용
          <textarea required name="message" rows={4} placeholder="업종, 목표, 예산 범위, 일정 등을 적어 주세요." className={fieldClass} />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm text-ink-soft">
        <input required name="privacyAgreed" type="checkbox" className="mt-1" />
        <span>개인정보 수집·이용에 동의합니다. <Link href="/privacy" className="font-semibold text-accent">처리방침</Link></span>
      </label>
      {submitted ? (
        <p role="status" className="text-sm font-semibold text-ink">상담 요청이 접수되었습니다. 확인 후 연락드리겠습니다.</p>
      ) : (
        <button type="submit" disabled={loading} className="inline-flex min-h-11 w-fit items-center rounded-md bg-accent px-4 text-sm font-semibold text-white disabled:opacity-60">
          {loading ? "접수 중" : "상담 요청"}
        </button>
      )}
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    </form>
  );
}
