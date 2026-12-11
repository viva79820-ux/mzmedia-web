"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { StaffRole } from "@/generated/prisma/client";
import { isManagerPlus, STAFF_ROLE_LABEL } from "@/lib/os";
import styles from "../../erp.module.css";

type Props = {
  id: string;
  hasLead: boolean;
  ownerId?: string;
  candidates: { id: string; name: string; role: StaffRole }[];
};

export default function EstimateTaskForm({ id, hasLead, ownerId, candidates }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const [workHref, setWorkHref] = useState<string>();
  const reviewers = candidates.filter((candidate) => isManagerPlus(candidate.role));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch(`/api/erp/estimates/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, action: submitter?.getAttribute("value") || "save-owner" }),
      });
      const result = await response.json();
      if (response.ok && result.workHref) setWorkHref(result.workHref);
      if (result.message) setFeedback({ text: result.message, error: !response.ok });
      if (response.ok) router.refresh();
    } catch {
      setFeedback({ text: "저장하지 못했습니다. 다시 시도해 주세요.", error: true });
    } finally {
      setPending(false);
    }
  }

  if (workHref) return <Link className={`${styles.button} ${styles.primary}`} href={workHref}>업무일정표에서 보기</Link>;

  function options(list: Props["candidates"]) {
    return list.map(({ id, name, role }) => <option key={id} value={id}>{name} · {STAFF_ROLE_LABEL[role]}</option>);
  }

  return (
    <form method="post" onSubmit={submit}>
      <fieldset className={`${styles.stack} ${styles.assignment}`} disabled={pending}>
        {!hasLead && <p className={styles.muted}>연결된 리드가 없는 견적입니다. 이 견적에서 직접 업무를 만들 수 있습니다.</p>}
        <div className={styles.assignmentRow}>
          <label>담당자
            <select name="assigneeId" required defaultValue={candidates.some((candidate) => candidate.id === ownerId) ? ownerId : ""}>
              <option value="">담당자 선택</option>
              {options(candidates)}
            </select>
          </label>
          <button className={styles.button} type="submit" value="save-owner" formNoValidate disabled={!candidates.length}>담당자 저장</button>
        </div>
        <hr />
        <label>업무명<input name="title" required maxLength={100} /></label>
        <div className={styles.assignmentRow}>
          <label>시작일<input name="startDate" type="date" /></label>
          <label>마감일<input name="dueDate" type="date" required /></label>
        </div>
        <label>검수자
          <select name="reviewerId" required defaultValue="">
            <option value="">검수자 선택</option>
            {options(reviewers)}
          </select>
        </label>
        <button className={`${styles.button} ${styles.primary}`} type="submit" value="create-task" disabled={!candidates.length || !reviewers.length}>
          업무·일정 만들기
        </button>
      </fieldset>
      <p className={feedback?.error ? styles.formError : styles.muted} role="status">
        {pending ? "저장 중…" : feedback?.text}
      </p>
    </form>
  );
}
