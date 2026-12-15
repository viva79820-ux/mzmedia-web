"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../../erp.module.css";

type Person = { id: string; name: string };
type FormRow = {
  id: string;
  name: string;
  body: string;
  labels: string;
  active: boolean;
  builtin: boolean;
  valid: boolean;
  steps: { value: string; label: string }[];
};

const ROLE_OPTIONS = [
  ["role:MANAGER", "권한 · 관리자"],
  ["role:SUPER_ADMIN", "권한 · 대표"],
] as const;

export function FormEditor({ forms, people }: { forms: FormRow[]; people: Person[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState(forms[0]?.id ?? "new");
  const current = forms.find((form) => form.id === selected);
  const [name, setName] = useState(current?.name ?? "");
  const [labels, setLabels] = useState(current?.labels ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  const [active, setActive] = useState(current?.active ?? true);
  const [steps, setSteps] = useState<string[]>(current?.steps.map((step) => step.value) ?? ["role:MANAGER"]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function load(id: string) {
    setSelected(id);
    const form = forms.find((item) => item.id === id);
    setName(form?.name ?? "");
    setLabels(form?.labels ?? "");
    setBody(form?.body ?? "");
    setActive(form?.active ?? true);
    setSteps(form?.steps.map((step) => step.value) ?? ["role:MANAGER"]);
    setNotice("");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch("/api/erp/approvals/forms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: selected === "new" ? "" : selected,
        name,
        labels,
        body,
        active,
        steps: steps.map((value) => value.startsWith("staff:")
          ? { kind: "STAFF", staffId: value.slice(6) }
          : { kind: "ROLE", role: value.slice(5) }),
      }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string; id?: string } | null;
    setBusy(false);
    if (!response.ok || !data?.ok || !data.id) {
      setNotice(data?.message || "저장하지 못했습니다.");
      return;
    }
    setSelected(data.id);
    setNotice("저장했습니다.");
    router.refresh();
  }

  const options = [
    ...ROLE_OPTIONS,
    ...people.map((person) => [`staff:${person.id}`, `사원 · ${person.name}`] as const),
  ];

  return (
    <form className={`${styles.card} ${styles.padded}`} onSubmit={save}>
      <label className={styles.field}>
        <span>양식</span>
        <select value={selected} onChange={(event) => load(event.target.value)}>
          {forms.map((form) => (
            <option key={form.id} value={form.id}>{form.name}{form.valid ? "" : " · 결재선 필요"}</option>
          ))}
          <option value="new">새 양식</option>
        </select>
      </label>
      <div className={styles.formGrid}>
        <label className={styles.field}>
          <span>폼 이름</span>
          <input value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className={styles.field}>
          <span>입력 항목</span>
          <input value={labels} onChange={(event) => setLabels(event.target.value)} required />
        </label>
      </div>
      <label className={styles.field}>
        <span>본문 템플릿</span>
        <textarea value={body} onChange={(event) => setBody(event.target.value)} />
      </label>
      <fieldset className={styles.field}>
        <legend>결재 단계</legend>
        <div className={styles.stack}>
          {steps.map((value, index) => (
            <div className={styles.line} key={`${value}-${index}`}>
              <span>{index + 1}단계</span>
              <select
                value={options.some((option) => option[0] === value) ? value : ""}
                onChange={(event) => setSteps((currentSteps) => currentSteps.map((step, stepIndex) => stepIndex === index ? event.target.value : step))}
              >
                {options.some((option) => option[0] === value) ? null : <option value="">지정된 직원 없음</option>}
                {options.map((option) => <option key={option[0]} value={option[0]}>{option[1]}</option>)}
              </select>
              <button className={styles.button} type="button" onClick={() => setSteps((currentSteps) => currentSteps.filter((_, stepIndex) => stepIndex !== index))}>삭제</button>
            </div>
          ))}
        </div>
      </fieldset>
      <label className={styles.field}>
        <span>사용</span>
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
      </label>
      <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={() => setSteps((currentSteps) => [...currentSteps, "role:SUPER_ADMIN"])}>단계 추가</button>
        <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy}>양식 저장</button>
      </div>
      <p className={styles.caption}>단계가 없으면 저장되지 않습니다. 저장 후 결재 메뉴가 열린 권한의 양식 목록에 나옵니다.</p>
      {current && !current.valid ? <p className={styles.warning}>이 결재선으로는 상신할 수 없습니다.</p> : null}
      {notice ? <p className={notice === "저장했습니다." ? styles.caption : styles.formError} role="status">{notice}</p> : null}
    </form>
  );
}
