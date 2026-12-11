"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { StaffRole } from "@/generated/prisma/client";
import { STAFF_ROLE_LABEL } from "@/lib/os";
import styles from "../erp.module.css";

type Props = {
  taskId: string;
  lastSeq: number;
  candidates: { id: string; name: string; role: StaffRole }[];
};

export default function TaskReviewerForm({ taskId, lastSeq, candidates }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const reviewerId = String(new FormData(form).get("reviewerId") ?? "");
    if (!reviewerId) {
      setFeedback({ text: "새 검수자를 선택해 주세요.", error: true });
      return;
    }
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch(`/api/erp/tasks/${taskId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "change-reviewer", reviewerId, lastSeq }),
      });
      const result = await response.json().catch(() => ({}));
      setFeedback({ text: result.message ?? "저장하지 못했습니다. 다시 시도해 주세요.", error: !response.ok });
      if (response.ok) form.reset();
      if (response.ok || response.status === 409) router.refresh();
    } catch {
      setFeedback({ text: "저장하지 못했습니다. 다시 시도해 주세요.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={send}>
      <fieldset className={`${styles.stack} ${styles.assignment}`} disabled={pending}>
        <div className={styles.assignmentRow}>
          <label>검수자 변경
            <select name="reviewerId" required defaultValue="">
              <option value="">새 검수자 선택</option>
              {candidates.map(({ id, name, role }) => <option key={id} value={id}>{name} · {STAFF_ROLE_LABEL[role]}</option>)}
            </select>
          </label>
          <button className={styles.button} type="submit" disabled={!candidates.length}>변경</button>
        </div>
      </fieldset>
      <p className={feedback?.error ? styles.formError : styles.muted} role="status">
        {pending ? "저장 중…" : feedback?.text}
      </p>
    </form>
  );
}
