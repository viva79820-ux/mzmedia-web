"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  JOB_CATEGORIES,
  JOB_LOCATIONS,
  POST_TYPE_LABEL,
} from "@/lib/job-categories";
import { styles } from "@/components/catalog/Catalog";

type JobFormProps = {
  defaultType?: "REQUEST" | "PROMOTE";
};

export function JobForm({ defaultType = "REQUEST" }: JobFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const form = new FormData(event.currentTarget);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: form.get("type"),
          category: form.get("category"),
          title: form.get("title"),
          content: form.get("content"),
          budget: form.get("budget"),
          location: form.get("location"),
          contact: form.get("contact"),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        id?: string;
        message?: string;
      };

      if (res.status === 401) {
        router.push("/auth/login?next=/jobs/new");
        return;
      }
      if (!res.ok || !data.ok || !data.id) {
        setError(data.message ?? "공고 등록에 실패했습니다.");
        return;
      }
      router.push(`/jobs/${data.id}`);
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${styles.panel} ${styles.stack}`}>
      <div className={styles.fields}>
        <fieldset className={styles.wide}>
          <legend>공고 유형</legend>
          <div className={styles.choices}>
            {(Object.keys(POST_TYPE_LABEL) as Array<"REQUEST" | "PROMOTE">).map(
              (type) => (
                <label key={type} className={styles.choice}>
                  <input
                    type="radio"
                    name="type"
                    value={type}
                    defaultChecked={type === defaultType}
                    required
                  />
                  {POST_TYPE_LABEL[type]}
                </label>
              ),
            )}
          </div>
        </fieldset>

        <label className={styles.field}>
          카테고리
          <select required name="category" defaultValue="">
            <option value="" disabled>
              선택해 주세요
            </option>
            {JOB_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          지역
          <select name="location" defaultValue="">
            <option value="">선택 안 함</option>
            {JOB_LOCATIONS.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
          </select>
        </label>

        <label className={`${styles.field} ${styles.wide}`}>
          제목
          <input
            required
            name="title"
            maxLength={120}
            placeholder="공고 제목을 입력해 주세요"
          />
        </label>

        <label className={styles.field}>
          예산 (선택)
          <input name="budget" placeholder="협의 또는 예산" />
        </label>

        <label className={styles.field}>
          연락처 (선택)
          <input name="contact" placeholder="전화, 이메일, 카카오 등" />
        </label>

        <label className={`${styles.field} ${styles.wide}`}>
          상세 내용
          <textarea
            required
            name="content"
            rows={10}
            minLength={10}
            placeholder="작업 범위, 일정, 참고 자료, 희망 조건을 적어 주세요."
          />
        </label>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={styles.actions}>
        <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={loading}>
          {loading ? "등록 중…" : "공고 등록"}
        </button>
        <Link className={`${styles.button} ${styles.outline}`} href="/jobs">
          목록으로
        </Link>
      </div>
    </form>
  );
}
