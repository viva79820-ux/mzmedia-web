"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  dayTitle,
  hashFragment,
  journalPath,
  matchActiveTags,
  monthCells,
  monthTitle,
  parseHashCommit,
  shiftMonth,
  type WorkTagView,
} from "@/lib/worklog";
import styles from "../erp.module.css";

type Entry = { id: string; workDate: string; body: string; tags: WorkTagView[] };
type Template = { id: string; name: string; body: string; tags: WorkTagView[] };

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

async function sendJson(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
  if (!response.ok || !data?.ok) return data?.message || "저장하지 못했습니다.";
  return "";
}

export function JournalBoard({
  viewerId,
  month,
  today,
  denied,
  view,
  staffOptions,
  entries,
  activeTags,
  catalog,
  manageTags,
  templates,
  initialDay,
  canManage,
}: {
  viewerId: string;
  month: string;
  today: string;
  denied: string | null;
  view: { staffId: string; staffName: string; canWrite: boolean } | null;
  staffOptions: { id: string; name: string }[] | null;
  entries: Entry[];
  activeTags: WorkTagView[];
  catalog: WorkTagView[];
  manageTags: WorkTagView[];
  templates: Template[];
  initialDay: string | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const dayRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLDialogElement>(null);
  const [day, setDay] = useState(initialDay);
  const [writing, setWriting] = useState(false);
  const [chosen, setChosen] = useState<WorkTagView[]>([]);
  const [hash, setHash] = useState("");
  const [detail, setDetail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const staffQuery = view && view.staffId !== viewerId ? view.staffId : undefined;
  const cells = monthCells(month);
  const year = Number(month.slice(0, 4));
  const years = [...new Set([...Array.from({ length: 9 }, (_, index) => 2024 + index), year])].sort((a, b) => a - b);

  useEffect(() => {
    if (!initialDay || !dayRef.current || dayRef.current.open) return;
    dayRef.current.showModal();
  }, [initialDay]);

  function openDay(iso: string) {
    setDay(iso);
    setWriting(false);
    setChosen([]);
    setHash("");
    setDetail("");
    setNotice("");
    dayRef.current?.showModal();
  }

  function addTag(tag: WorkTagView) {
    setChosen((current) => (current.some((item) => item.id === tag.id) ? current : [...current, tag]));
  }

  function onHash(value: string) {
    setHash(value);
    const parsed = parseHashCommit(value);
    if (parsed.kind === "pending") {
      setNotice(value.includes("#") ? "콤마 전에는 확정하지 않고 입력을 이어 받습니다." : "");
      return;
    }
    if (parsed.kind === "empty") {
      setNotice("프로젝트 이름을 # 뒤에 적고 콤마로 확정해 주세요.");
      return;
    }
    const matched = matchActiveTags(parsed.names, catalog);
    if (matched.unknown.length || matched.inactive.length) {
      const parts = [
        matched.unknown.length ? `등록된 프로젝트가 아닙니다: ${matched.unknown.join(", ")}` : "",
        matched.inactive.length ? `비활성 프로젝트는 새 입력에서 빠집니다: ${matched.inactive.join(", ")}` : "",
      ].filter(Boolean);
      setNotice(`${parts.join(" ")} 태그를 만들지 않습니다.`);
      return;
    }
    setChosen((current) => {
      const next = [...current];
      for (const tag of matched.tags) {
        if (!next.some((item) => item.id === tag.id)) next.push(tag);
      }
      return next;
    });
    setHash("");
    setNotice("콤마에서 한 묶음으로 확정했습니다. 상세 문장을 붙여 저장해 주세요.");
  }

  function applyTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    const active = template.tags.filter((tag) => tag.active);
    const skipped = template.tags.filter((tag) => !tag.active);
    setChosen(active);
    setDetail(template.body);
    setNotice(skipped.length ? `비활성 프로젝트는 새 입력에서 빠집니다: ${skipped.map((tag) => tag.name).join(", ")}` : "양식의 태그와 문장을 채웠습니다.");
  }

  async function saveEntry() {
    if (!day || !view?.canWrite) return;
    if (hash.includes("#")) {
      setNotice("콤마로 확정하지 않은 이름은 저장되지 않습니다.");
      return;
    }
    if (!chosen.length) {
      setNotice("태그를 한 개 이상 확정해 주세요.");
      return;
    }
    setBusy(true);
    const error = await sendJson("/api/erp/journal", "POST", { workDate: day, body: detail, tagIds: chosen.map((tag) => tag.id) });
    setBusy(false);
    if (error) {
      setNotice(error);
      return;
    }
    setChosen([]);
    setDetail("");
    setNotice("이 날짜에 묶음을 저장했습니다.");
    router.refresh();
  }

  async function removeEntry(id: string) {
    if (!window.confirm("이 묶음을 삭제할까요?")) return;
    setBusy(true);
    const error = await sendJson(`/api/erp/journal/${id}`, "DELETE");
    setBusy(false);
    setNotice(error || "묶음을 삭제했습니다.");
    if (!error) router.refresh();
  }

  const dayEntries = entries.filter((entry) => entry.workDate === day);
  const fragment = hashFragment(hash);
  const suggestions = fragment === null ? [] : activeTags.filter((tag) => tag.name.includes(fragment)).slice(0, 8);

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>업무일지</h1>
          <p>{view ? (view.canWrite ? `${view.staffName} 본인 작성` : `${view.staffName} · 조회만`) : "업무일지"}</p>
        </div>
        {view?.canWrite && (
          <button type="button" className={styles.button} onClick={() => formRef.current?.showModal()}>
            프로젝트 양식 추가
          </button>
        )}
      </div>
      {denied && <p className={styles.warning}>{denied}</p>}
      <section className={styles.card}>
        <div className={styles.calTop}>
          <Link className={styles.button} href={journalPath(shiftMonth(month, -1), staffQuery)}>이전</Link>
          <h2>{monthTitle(month)}</h2>
          <form
            className={styles.calJump}
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const year = String(data.get("year") ?? "");
              const part = String(data.get("monthPart") ?? "").padStart(2, "0");
              router.push(journalPath(`${year}-${part}`, staffQuery));
            }}
          >
            <select name="year" aria-label="연" defaultValue={month.slice(0, 4)}>
              {years.map((year) => <option key={year}>{year}</option>)}
            </select>
            <select name="monthPart" aria-label="월" defaultValue={String(Number(month.slice(5)))}>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={index + 1}>{index + 1}</option>
              ))}
            </select>
            <button className={styles.button} type="submit">조회</button>
          </form>
          <Link className={styles.button} href={journalPath(shiftMonth(month, 1), staffQuery)}>다음</Link>
        </div>
        <div className={styles.calGrid}>
          {WEEK.map((name) => <div key={name} className={styles.calWd}>{name}</div>)}
          {cells.map((cell, index) => {
            if (!cell.iso) return <div key={`out-${index}`} className={`${styles.calDay} ${styles.calOut}`}><span>{cell.label}</span></div>;
            const iso = cell.iso;
            const lines = entries.filter((entry) => entry.workDate === iso);
            return (
              <button key={iso} type="button" className={styles.calDay} data-today={iso === today || undefined} disabled={!view} onClick={() => openDay(iso)}>
                <span className={styles.calNum}>{cell.label}</span>
                {lines.slice(0, 3).map((entry) => (
                  <span key={entry.id} className={styles.calLine}>{entry.tags.map((tag) => tag.name).join(" · ")}</span>
                ))}
                {lines.length > 3 && <span className={styles.calMore}>… {lines.length - 3}건</span>}
              </button>
            );
          })}
        </div>
      </section>

      {canManage && <TagManager tags={manageTags} />}

      {staffOptions && (
        <form className={styles.staffPick} action="/erp/journal">
          <input type="hidden" name="month" value={month} />
          <label>
            직원 선택
            <select
              name="staff"
              aria-label="직원 선택"
              defaultValue={view?.staffId ?? viewerId}
              onChange={(event) => event.currentTarget.form?.requestSubmit()}
            >
              {staffOptions.map((person) => (
                <option key={person.id} value={person.id}>{person.name}{person.id === viewerId ? " (본인)" : ""}</option>
              ))}
            </select>
          </label>
        </form>
      )}

      <dialog ref={dayRef} className={styles.wide} onClick={(event) => { if (event.target === dayRef.current) dayRef.current?.close(); }}>
        <div className={styles.dlgHead}>
          <h2>{day ? `${dayTitle(day)}${view?.canWrite ? " · 입력" : " · 조회"}` : "업무일지"}</h2>
          <div className={styles.calJump}>
            {view?.canWrite && <button type="button" className={styles.button} onClick={() => setWriting(true)}>+</button>}
            <button type="button" className={styles.button} onClick={() => dayRef.current?.close()}>닫기</button>
          </div>
        </div>
        <div className={styles.dlgBody}>
          {dayEntries.length === 0 && <p className={styles.muted}>아직 묶음이 없습니다.</p>}
          {dayEntries.map((entry) => (
            <article key={entry.id} className={styles.bundle}>
              <p>
                {entry.tags.map((tag) => (
                  <span key={tag.id} className={styles.tag} style={{ background: tag.color }}>
                    {tag.name}{tag.active ? "" : " · 비활성"}
                  </span>
                ))}
              </p>
              <p>{entry.body || "상세 문장 없음"}</p>
              {view?.canWrite && (
                <button type="button" className={styles.button} disabled={busy} onClick={() => removeEntry(entry.id)}>이 묶음 삭제</button>
              )}
            </article>
          ))}
          {view?.canWrite && !writing && <p className={styles.muted}>+ 를 누르면 이 날짜에 묶음을 추가합니다.</p>}
          {view?.canWrite && writing && (
            <div className={styles.stack}>
              {templates.length > 0 && (
                <label className={styles.field}>
                  <span>양식 불러오기</span>
                  <select defaultValue="" onChange={(event) => { applyTemplate(event.target.value); event.target.value = ""; }}>
                    <option value="">선택</option>
                    {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
                  </select>
                </label>
              )}
              <div className={styles.field}>
                <span>입력</span>
                <div>
                  {chosen.map((tag) => (
                    <button key={tag.id} type="button" className={styles.tag} style={{ background: tag.color }} onClick={() => setChosen((current) => current.filter((item) => item.id !== tag.id))}>
                      {tag.name} ×
                    </button>
                  ))}
                </div>
                <input value={hash} aria-label="프로젝트 태그" placeholder="#프로젝트," onChange={(event) => onHash(event.target.value)} />
                {suggestions.length > 0 && (
                  <div className={styles.suggest}>
                    {suggestions.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => {
                          addTag(tag);
                          setHash((current) => current.slice(0, current.lastIndexOf("#")));
                          setNotice("");
                        }}
                      >
                        {tag.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <label className={styles.field}>
                <span>상세 문장</span>
                <textarea value={detail} onChange={(event) => setDetail(event.target.value)} />
              </label>
              <div className={styles.pick}>
                {activeTags.map((tag) => (
                  <button key={tag.id} type="button" className={styles.button} style={{ borderColor: tag.color }} onClick={() => addTag(tag)}>
                    {tag.name}
                  </button>
                ))}
              </div>
              <button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy} onClick={() => saveEntry().catch(() => setNotice("저장하지 못했습니다."))}>
                이 날짜에 저장
              </button>
            </div>
          )}
          {!view?.canWrite && view && <p className={styles.muted}>다른 직원 일지는 조회만 됩니다.</p>}
          {notice && <p className={styles.warning} role="status">{notice}</p>}
        </div>
      </dialog>

      {view?.canWrite && <TemplateDialog dialogRef={formRef} tags={activeTags} />}
    </>
  );
}

function TemplateDialog({ dialogRef, tags }: { dialogRef: { current: HTMLDialogElement | null }; tags: WorkTagView[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: { preventDefault(): void }) {
    event.preventDefault();
    setBusy(true);
    const error = await sendJson("/api/erp/journal/templates", "POST", { name, body, tagIds: picked });
    setBusy(false);
    if (error) {
      setNotice(error);
      return;
    }
    setName("");
    setBody("");
    setPicked([]);
    setNotice("");
    dialogRef.current?.close();
    router.refresh();
  }

  return (
    <dialog ref={dialogRef} className={styles.sheet} onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current?.close(); }}>
      <form onSubmit={(event) => save(event).catch(() => setNotice("저장하지 못했습니다."))}>
        <div className={styles.dlgHead}>
          <h2>프로젝트 양식 추가</h2>
          <button type="button" className={styles.button} onClick={() => dialogRef.current?.close()}>닫기</button>
        </div>
        <div className={styles.dlgBody}>
          <label className={styles.field}><span>양식 이름</span><input value={name} required onChange={(event) => setName(event.target.value)} /></label>
          <fieldset className={styles.field}>
            <legend>프로젝트</legend>
            <div className={styles.pick}>
              {tags.map((tag) => (
                <label key={tag.id}>
                  <input
                    type="checkbox"
                    checked={picked.includes(tag.id)}
                    onChange={(event) => setPicked((current) => event.target.checked ? [...current, tag.id] : current.filter((id) => id !== tag.id))}
                  />
                  {tag.name}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={styles.field}><span>상세 문장</span><textarea value={body} onChange={(event) => setBody(event.target.value)} /></label>
          <p className={styles.muted}>이 계정에만 저장됩니다. 작성 중 고르면 태그와 문장이 채워집니다.</p>
          {notice && <p className={styles.warning}>{notice}</p>}
          <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy}>양식 저장</button>
        </div>
      </form>
    </dialog>
  );
}

function TagManager({ tags }: { tags: WorkTagView[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(input: { id?: string; name: string; color: string; active: boolean }) {
    setBusy(true);
    const error = await sendJson("/api/erp/journal/tags", "POST", input);
    setBusy(false);
    setNotice(error);
    if (!error) router.refresh();
    return error;
  }

  return (
    <section className={`${styles.card} ${styles.padded}`}>
      <h2>프로젝트</h2>
      <p className={styles.muted}>이름, 색, 활성 여부는 대표와 관리자가 바꿉니다. 비활성 프로젝트는 새 태그에서 빠지고 과거 일지에는 남습니다.</p>
      {tags.map((tag) => (
        <form
          key={`${tag.id}:${tag.name}:${tag.color}:${tag.active}`}
          className={styles.tagRow}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            save({
              id: tag.id,
              name: String(data.get("name") ?? ""),
              color: String(data.get("color") ?? ""),
              active: data.get("active") === "on",
            }).catch(() => setNotice("저장하지 못했습니다."));
          }}
        >
          <input name="name" defaultValue={tag.name} aria-label={`${tag.name} 이름`} required />
          <input name="color" type="color" defaultValue={tag.color} aria-label={`${tag.name} 색`} />
          <label><input name="active" type="checkbox" defaultChecked={tag.active} /> 활성</label>
          <button className={styles.button} type="submit" disabled={busy}>저장</button>
        </form>
      ))}
      <form
        className={styles.tagRow}
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          save({ name: String(data.get("name") ?? ""), color: String(data.get("color") ?? "#1A4AAC"), active: true })
            .then((failed) => { if (!failed) form.reset(); })
            .catch(() => setNotice("저장하지 못했습니다."));
        }}
      >
        <input name="name" placeholder="새 프로젝트" aria-label="새 프로젝트 이름" required />
        <input name="color" type="color" defaultValue="#1A4AAC" aria-label="새 프로젝트 색" />
        <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy}>등록</button>
      </form>
      {notice && <p className={styles.warning}>{notice}</p>}
    </section>
  );
}
