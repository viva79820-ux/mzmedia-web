"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const fieldClass = "w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:outline focus:outline-2 focus:outline-accent";

export function InquiryComposer({ question }: { question: string }) {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [message, setMessage] = useState(question);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/home/inquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ companyName, message, question: question || message }),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(body?.error || "문의를 남기지 못했습니다.");
        return;
      }
      router.push("/mypage");
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mt-5 grid gap-4" onSubmit={onSubmit}>
      <label className="grid gap-1.5 text-sm font-semibold text-ink">
        매장 또는 회사 이름
        <input
          required
          value={companyName}
          onChange={(event) => setCompanyName(event.target.value)}
          className={fieldClass}
          placeholder="회사명이나 상호를 적어 주세요."
        />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-ink">
        문의 내용
        <textarea
          required
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={fieldClass}
          placeholder="업종, 필요한 서비스, 궁금한 점을 남겨 주세요."
        />
      </label>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex min-h-11 w-fit items-center rounded-md bg-accent px-4 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? "보내는 중" : "문의 남기기"}
      </button>
    </form>
  );
}
