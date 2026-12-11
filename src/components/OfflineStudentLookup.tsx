"use client";

import { useState } from "react";
import { Facts, styles } from "@/components/catalog/Catalog";

type StudentResult = {
  name: string;
  phoneMasked: string;
  startDate: string;
  endDate: string;
  totalSessions: number | string;
  usedSessions: number | string;
  remainingSessions: number | string;
  sessionDates: string[];
};

export function OfflineStudentLookup() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [student, setStudent] = useState<StudentResult | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setStudent(null);

    try {
      const response = await fetch("/api/offline-students/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        message?: string;
        student?: StudentResult;
      };

      if (!response.ok || !data.ok || !data.student) {
        setError(data.message ?? "조회에 실패했습니다.");
        return;
      }

      setStudent(data.student);
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className={styles.split}>
        <section className={styles.panel}>
          <h2>수강 정보 확인</h2>
          <form onSubmit={handleSubmit} className={styles.stack}>
            <div className={styles.fields}>
              <label className={styles.field}>
                성함
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="등록한 성함"
                  autoComplete="name"
                />
              </label>
              <label className={styles.field}>
                전화번호
                <input
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="등록한 전화번호"
                  autoComplete="tel"
                  inputMode="tel"
                />
              </label>
            </div>
            <div className={styles.actions}>
              <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={loading}>
                {loading ? "조회 중…" : "조회하기"}
              </button>
            </div>
            {error ? <p className={styles.error}>{error}</p> : null}
          </form>
        </section>
        <aside className={`${styles.panel} ${styles.soft}`}>
          <h2>조회할 수 있는 정보</h2>
          <Facts
            rows={[
              ["수강생", "등록한 성함"],
              ["수강 횟수", "총 회차, 사용 회차, 잔여 회차"],
              ["수업 일정", "시작일, 종료일, 회차별 수업일"],
            ]}
          />
        </aside>
      </div>
      {student ? (
        <section className={styles.panel}>
          <h2>수강 조회 결과</h2>
          <p>
            {student.name} · 연락처 {student.phoneMasked}
          </p>
          <Facts
            rows={[
              ["수업 시작일", String(student.startDate)],
              ["수업 종료일", String(student.endDate)],
              ["총 회차", String(student.totalSessions)],
              ["사용 회차", String(student.usedSessions)],
              ["잔여 회차", String(student.remainingSessions)],
            ]}
          />
          <h3>회차별 수업일</h3>
          {student.sessionDates.length > 0 ? (
            <ul className={styles.list}>
              {student.sessionDates.map((date, index) => (
                <li key={`${date}-${index}`}>
                  {index + 1}회 {date}
                </li>
              ))}
            </ul>
          ) : (
            <p>등록된 회차별 수업일이 없습니다.</p>
          )}
        </section>
      ) : null}
    </>
  );
}
