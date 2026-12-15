"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../../../erp.module.css";

export function ApprovalActions({
  id,
  canApprove,
  canWithdraw,
  isSubmitter,
}: {
  id: string;
  canApprove: boolean;
  canWithdraw: boolean;
  isSubmitter: boolean;
}) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(action: "approve" | "reject" | "withdraw") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch(`/api/erp/approvals/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, comment }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
    setBusy(false);
    if (!response.ok || !data?.ok) {
      setNotice(data?.message || "처리하지 못했습니다.");
      return;
    }
    setComment("");
    router.refresh();
  }

  return (
    <div className={styles.stack}>
      <label className={styles.field}>
        <span>의견</span>
        <input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="승인 또는 반려 의견" />
      </label>
      <div className={styles.actions}>
        <button className={`${styles.button} ${styles.primary}`} type="button" disabled={!canApprove || busy} onClick={() => send("approve")}>승인</button>
        <button className={styles.button} type="button" disabled={!canApprove || busy} onClick={() => send("reject")}>반려</button>
        {isSubmitter ? (
          <button className={styles.button} type="button" disabled={!canWithdraw || busy} onClick={() => send("withdraw")}>회수</button>
        ) : null}
      </div>
      {canApprove ? null : <p className={styles.caption}>현재 단계 대상만 승인·반려할 수 있습니다.</p>}
      {notice ? <p className={styles.formError} role="alert">{notice}</p> : null}
    </div>
  );
}
