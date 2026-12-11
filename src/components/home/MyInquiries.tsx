"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Row = {
  id: string;
  companyName: string;
  question: string;
  message: string;
  reply: string;
  status: string;
  createdAt: string;
  repliedAt: string;
};

export function MyInquiries() {
  const [rows, setRows] = useState<Row[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/home/inquiry")
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { inquiries?: Row[]; error?: string } | null;
        if (cancelled) return;
        if (!response.ok) {
          setError(body?.error || "문의 현황을 불러오지 못했습니다.");
          setReady(true);
          return;
        }
        setRows(body?.inquiries ?? []);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setError("문의 현황을 불러오지 못했습니다.");
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return <p className="mt-4 text-sm text-muted">문의 현황을 불러오는 중입니다.</p>;
  if (error) return <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>;
  if (rows.length === 0) {
    return (
      <div className="mt-4">
        <p className="text-sm leading-6 text-ink-soft">아직 접수한 문의가 없습니다.</p>
        <Link href="/inquiries" className="mt-4 inline-flex min-h-11 items-center rounded-md border border-[#d4dfe8] px-4 text-sm font-semibold text-accent">
          1:1 문의 남기기
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-2">
      {rows.map((row) => {
        const title = row.companyName || row.question || "문의";
        const answered = row.status === "답변 완료";
        return (
          <details key={row.id} className="rounded-md border border-line px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              {title} · {answered ? "답변 완료" : "접수 완료"}
            </summary>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink">{row.message}</p>
            {row.reply ? (
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink-soft">{row.reply}</p>
            ) : (
              <p className="mt-3 text-sm text-muted">답변 전입니다.</p>
            )}
          </details>
        );
      })}
    </div>
  );
}
