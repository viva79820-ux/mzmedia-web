"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { safeNext } from "@/lib/safe-next";

export function LoginForm({ staff = false }: { staff?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get("next");
  const next = staff ? "/os" : safeNext(requested, "/mypage");
  const forInquiry = next.startsWith("/inquiries");
  const forJobs = next.startsWith("/jobs");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const form = new FormData(event.currentTarget);
    try {
      const res = await fetch(staff ? "/api/os/auth/login" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
          ...(staff ? { next: requested } : {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; next?: string };
      if (!res.ok || !data.ok) {
        setError(data.message ?? "로그인에 실패했습니다.");
        return;
      }
      router.push(staff ? data.next || "/erp/work" : next);
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[1.75rem] border border-line bg-white p-6 shadow-[0_20px_50px_rgba(16,20,26,0.06)] md:p-8"
    >
      {forInquiry ? (
        <p className="mb-5 rounded-2xl bg-paper px-4 py-3 text-sm leading-6 text-ink-soft">
          아이디가 있으면 로그인합니다. 문의는 전화 상담 또는 로그인 후 마이페이지에서 남길 수 있습니다.
        </p>
      ) : forJobs ? (
        <p className="mb-5 rounded-2xl bg-paper px-4 py-3 text-sm leading-6 text-ink-soft">
          공고 등록을 위해 로그인해 주세요. 로그인 후 작성 중이던 공고로 돌아갑니다.
        </p>
      ) : null}
      <label className="block text-sm">
        <span className="mb-2 block font-medium text-ink">{staff ? "회사 메일 또는 직원 아이디" : "아이디"}</span>
        <input
          required
          name="username"
          autoComplete="username"
          className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none transition focus:border-accent"
        />
      </label>
      <label className="mt-5 block text-sm">
        <span className="mb-2 block font-medium text-ink">비밀번호</span>
        <input
          required
          name="password"
          type="password"
          autoComplete="current-password"
          className="w-full rounded-xl border border-line bg-paper px-4 py-3 outline-none transition focus:border-accent"
        />
      </label>

      {error && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className={`mt-6 w-full rounded-full px-5 py-3.5 text-sm font-semibold text-white transition disabled:opacity-60 ${staff ? "bg-ink hover:bg-ink-soft" : "bg-accent hover:bg-accent-deep"}`}
      >
        {loading ? "로그인 중…" : "로그인"}
      </button>

      {staff ? (
        <div className="mt-3 grid gap-2">
          <Link
            href="/admin/account?request=signup"
            className="flex w-full items-center justify-center rounded-full border border-line px-5 py-3.5 text-sm font-semibold text-ink transition hover:border-accent hover:text-accent"
          >
            회원가입
          </Link>
          <Link
            href="/admin/account?request=recovery"
            className="flex w-full items-center justify-center rounded-full border border-line px-5 py-3.5 text-sm font-semibold text-ink transition hover:border-accent hover:text-accent"
          >
            아이디/비번 잊어버리셨다면?
          </Link>
        </div>
      ) : (
        <Link
          href={`/auth/signup?next=${encodeURIComponent(next)}`}
          className="mt-3 flex w-full items-center justify-center rounded-full border border-line px-5 py-3.5 text-sm font-semibold text-ink transition hover:border-accent hover:text-accent"
        >
          회원가입
        </Link>
      )}
    </form>
  );
}
