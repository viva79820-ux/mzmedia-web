"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { StaffRole } from "@/generated/prisma/client";
import styles from "../erp.module.css";

const ROLES: [StaffRole, string][] = [
  ["SUPER_ADMIN", "대표 · SUPER_ADMIN"],
  ["MANAGER", "관리자 · MANAGER"],
  ["EMPLOYEE", "사원 · EMPLOYEE"],
  ["FREELANCER", "사원 · FREELANCER"],
  ["ACCOUNTING", "사원 · ACCOUNTING"],
];

type Profile = {
  id: string;
  name: string;
  title: string;
  phone: string;
  email: string;
  hireDate: string;
  photoUrl: string;
  schedule: "FULL" | "AM" | "PM";
  role: StaffRole;
  lockRole: boolean;
  hourlyWage: number | null;
  department: string;
  active: boolean;
};

export function StaffEditor({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const wage = String(form.get("hourlyWage") ?? "").trim();
    setPending(true);
    try {
      const response = await fetch("/api/erp/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: profile.id,
          name: String(form.get("name") ?? ""),
          title: String(form.get("title") ?? ""),
          phone: String(form.get("phone") ?? ""),
          email: String(form.get("email") ?? ""),
          hireDate: String(form.get("hireDate") ?? ""),
          photoUrl: String(form.get("photoUrl") ?? ""),
          schedule: String(form.get("schedule") ?? ""),
          role: String(form.get("role") ?? ""),
          hourlyWage: wage === "" ? null : Number(wage),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { message?: string };
      setFeedback({ text: result.message ?? "저장하지 못했습니다.", error: !response.ok });
      if (response.ok) router.refresh();
    } catch {
      setFeedback({ text: "저장하지 못했습니다.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={styles.assignment} onSubmit={onSubmit}>
      <div className={styles.assignmentRow}>
        <label>이름<input name="name" defaultValue={profile.name} required maxLength={40} /></label>
        <label>직급<input name="title" defaultValue={profile.title} maxLength={40} /></label>
        <label>전화<input name="phone" defaultValue={profile.phone} maxLength={30} /></label>
        <label>회사 메일<input name="email" defaultValue={profile.email} /></label>
      </div>
      <div className={styles.assignmentRow}>
        <label>입사일<input name="hireDate" type="date" defaultValue={profile.hireDate} /></label>
        <label>근무유형
          <select name="schedule" defaultValue={profile.schedule}>
            <option value="FULL">풀타임 09:00–18:00</option>
            <option value="AM">오전 09:00–13:00</option>
            <option value="PM">오후 14:00–18:00</option>
          </select>
        </label>
        <label>역할
          {profile.lockRole && <input type="hidden" name="role" value={profile.role} />}
          <select name={profile.lockRole ? undefined : "role"} defaultValue={profile.role} disabled={profile.lockRole}>
            {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>시급<input name="hourlyWage" inputMode="numeric" defaultValue={profile.hourlyWage ?? ""} /></label>
      </div>
      <label>사진 주소<input name="photoUrl" defaultValue={profile.photoUrl} placeholder="https://" maxLength={400} /></label>
      <p className={styles.muted}>
        {profile.active ? "재직" : "비활성"} · 부서 {profile.department || "—"} · 비밀번호와 재직은 <a className={styles.textLink} href="/os/staff">직원 계정</a>에서 관리합니다. 시급은 이 화면의 대표에게만 보입니다.
      </p>
      {profile.lockRole && <p className={styles.muted}>활성 대표가 한 명이라 역할을 바꿀 수 없습니다.</p>}
      <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={pending}>인사 정보 저장</button>
      {feedback && <p className={feedback.error ? styles.formError : styles.muted}>{feedback.text}</p>}
    </form>
  );
}
