"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { leaveWeekdays, type FieldDef } from "@/lib/approval";
import styles from "../erp.module.css";

type FormChoice = {
  id: string;
  key: string;
  name: string;
  body: string;
  fields: FieldDef[];
  steps: { order: number; label: string }[];
};

function dateSeed(form: FormChoice | undefined, date: string) {
  if (!form || form.key !== "leave" || !date) return {};
  const next: Record<string, string> = {};
  for (const field of form.fields) {
    if (field.label === "시작일" || field.label === "종료일") next[field.key] = date;
  }
  return next;
}

export function ApprovalComposer({
  owner,
  staffName,
  staffTitle,
  forms,
  initialDate,
  balance,
}: {
  owner: boolean;
  staffName: string;
  staffTitle: string;
  forms: FormChoice[];
  initialDate: string;
  balance: { accrued: number | null; used: number; remaining: number | null };
}) {
  const leaveForm = forms.find((item) => item.key === "leave");
  const opened = initialDate && leaveForm ? leaveForm : forms[0];
  const [formId, setFormId] = useState(opened?.id ?? "");
  const [values, setValues] = useState<Record<string, string>>(() => dateSeed(opened, initialDate));
  const [body, setBody] = useState(opened?.body ?? "");
  const [token] = useState(() => crypto.randomUUID());
  const [notice, setNotice] = useState("");
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const form = forms.find((item) => item.id === formId) ?? forms[0];
  const days = useMemo(() => (form ? leaveWeekdays(form.key, form.fields, values) : null), [form, values]);

  function choose(nextId: string) {
    const next = forms.find((item) => item.id === nextId);
    setFormId(nextId);
    setValues({});
    setBody(next?.body ?? "");
    setDone(null);
    setNotice("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form || busy || done) return;
    setBusy(true);
    setNotice("");
    const response = await fetch("/api/erp/approvals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ formId: form.id, values, body, clientToken: token }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string; number?: string; id?: string } | null;
    setBusy(false);
    if (!response.ok || !data?.ok || !data.id || !data.number) {
      setNotice(data?.message || "상신하지 못했습니다.");
      return;
    }
    setDone({ id: data.id, number: data.number });
    setNotice("");
  }

  if (!form) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <p>상신할 수 있는 양식이 없습니다. 대표가 결재선을 저장하면 여기에 나옵니다.</p>
        {owner ? <Link className={styles.button} href="/erp/approvals/forms">양식 관리</Link> : null}
      </section>
    );
  }

  return (
    <form onSubmit={submit}>
      <div className={styles.actions} style={{ justifyContent: "flex-end", marginBottom: 10 }}>
        {owner ? <Link className={styles.button} href="/erp/approvals/forms">양식 관리</Link> : null}
      </div>
      <div className={styles.columns}>
        <section className={`${styles.card} ${styles.padded}`}>
          <label className={styles.field}>
            <span>양식</span>
            <select value={form.id} onChange={(event) => choose(event.target.value)}>
              {forms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className={styles.formGrid}>
            {form.fields.map((field) => (
              <label className={styles.field} key={field.key}>
                <span>{field.label}</span>
                {field.kind === "long" ? (
                  <textarea
                    value={values[field.key] ?? ""}
                    required
                    onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  />
                ) : (
                  <input
                    type={field.kind === "date" ? "date" : "text"}
                    value={field.kind === "name" ? staffName : form.key === "leave" && field.label === "직급" ? staffTitle : values[field.key] ?? ""}
                    readOnly={field.kind === "name" || (form.key === "leave" && field.label === "직급")}
                    required
                    onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
                  />
                )}
              </label>
            ))}
          </div>
          {form.key === "leave" ? (
            <p className={styles.warning}>
              {days === null
                ? "시작일과 종료일을 고르면 평일 수를 셉니다. 반차는 없습니다."
                : days < 1
                  ? "이 기간의 평일은 0일입니다. 평일이 없으면 상신할 수 없습니다."
                  : balance.accrued === null
                    ? "입사일 확인이 필요합니다. 잔여를 계산하지 못했지만 상신은 할 수 있습니다. 반차는 없습니다."
                    : balance.remaining !== null && balance.remaining < days
                      ? `잔여 연차 ${balance.remaining}일, 신청 ${days}일(평일). 부족해도 상신할 수 있습니다. 반차는 없습니다.`
                      : `평일 ${days}일. 잔여 ${balance.remaining}일. 반차는 없습니다.`}
            </p>
          ) : null}
          <label className={styles.field}>
            <span>본문</span>
            <textarea className={styles.editor} value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          <div className={styles.actions}>
            <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy || Boolean(done)}>상신</button>
          </div>
          {notice ? <p className={styles.formError} role="alert">{notice}</p> : null}
          {done ? <p role="status">{done.number} 문서를 올렸습니다. <Link href={`/erp/approvals/list/${done.id}`}>문서 보기</Link></p> : null}
        </section>
        <aside className={`${styles.card} ${styles.padded}`}>
          <h2>결재선</h2>
          <div className={styles.stack}>
            {form.steps.map((step, index) => (
              <div className={styles.line} key={step.order}>
                <span>{step.order}. {step.label}</span>
                <span className={styles.badge}>{index === 0 ? "대기" : "이후"}</span>
              </div>
            ))}
          </div>
          <p className={styles.caption}>한 명이 승인한 뒤에 다음 단계가 열립니다.</p>
        </aside>
      </div>
    </form>
  );
}
