"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ERP_REVIEW_TEXT_MAX, type ErpReviewAction } from "@/lib/erp-schedule";
import styles from "../erp.module.css";

type Props = {
  taskId: string;
  lastSeq: number;
  actions: ErpReviewAction[];
};

export default function TaskReviewForm({ taskId, lastSeq, actions }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const submitting = actions.includes("submit");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") as ErpReviewAction | null;
    const text = String(new FormData(form).get("text") ?? "").trim();
    if (!action) return;
    if (!text && action !== "approve") {
      setFeedback({ text: action === "submit" ? "결과 메모를 입력해 주세요." : "수정할 부분을 의견으로 입력해 주세요.", error: true });
      return;
    }
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch(`/api/erp/tasks/${taskId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, text, lastSeq }),
      });
      const result = await response.json().catch(() => ({}));
      setFeedback({ text: result.message ?? "저장하지 못했습니다. 다시 시도해 주세요.", error: !response.ok });
      if (response.ok) form.reset();
      if (response.ok || response.status === 403 || response.status === 409) router.refresh();
    } catch {
      setFeedback({ text: "저장하지 못했습니다. 다시 시도해 주세요.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" onSubmit={send}>
      {actions.length > 0 && (
        <fieldset className={`${styles.stack} ${styles.assignment}`} disabled={pending}>
          <label>{submitting ? "결과 메모 또는 공유 링크" : "검수 의견"}
            <textarea
              name="text"
              rows={4}
              maxLength={ERP_REVIEW_TEXT_MAX}
              placeholder={submitting ? "완료 내용과 검수할 부분을 적어주세요." : "수정 요청 시 고칠 부분을 적어주세요. 승인 시에는 선택입니다."}
            />
          </label>
          <div className={styles.assignmentRow}>
            {submitting ? (
              <button className={`${styles.button} ${styles.primary}`} type="submit" value="submit">검수 요청</button>
            ) : (
              <>
                <button className={styles.button} type="submit" value="request-changes">수정 요청</button>
                <button className={`${styles.button} ${styles.primary}`} type="submit" value="approve">승인 완료</button>
              </>
            )}
          </div>
        </fieldset>
      )}
      <p className={feedback?.error ? styles.formError : styles.muted} role="status">
        {pending ? "저장 중…" : feedback?.text}
      </p>
    </form>
  );
}
