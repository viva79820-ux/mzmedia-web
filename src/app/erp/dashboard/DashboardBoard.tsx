"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  dashboardLabels,
  dashboardPath,
  dayTitle,
  journalPath,
  monthCells,
  monthTitle,
  shiftMonth,
  type WorkTagView,
} from "@/lib/worklog";
import styles from "../erp.module.css";

type Entry = { id: string; staffId: string; staffName: string; workDate: string; body: string; tags: WorkTagView[] };

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const CELL_LIMIT = 3;

export function DashboardBoard({
  month,
  today,
  denied,
  staffOptions,
  selected,
  entries,
}: {
  month: string;
  today: string;
  denied: string | null;
  staffOptions: { id: string; name: string }[] | null;
  selected: string;
  entries: Entry[];
}) {
  const router = useRouter();
  const dayRef = useRef<HTMLDialogElement>(null);
  const issueRef = useRef<HTMLDialogElement>(null);
  const [day, setDay] = useState<string | null>(null);
  const [tagId, setTagId] = useState<string | null>(null);
  const labels = dashboardLabels(entries);
  const cells = monthCells(month);
  const year = Number(month.slice(0, 4));
  const years = [...new Set([...Array.from({ length: 9 }, (_, index) => 2024 + index), year])].sort((a, b) => a - b);
  const dayLabels = labels.filter((label) => label.workDate === day);
  const issues = entries.filter((entry) => entry.workDate === day && entry.tags.some((tag) => tag.id === tagId));
  const issueTag = labels.find((label) => label.workDate === day && label.id === tagId);
  const staffQuery = selected || undefined;

  function openDay(iso: string) {
    setDay(iso);
    dayRef.current?.showModal();
  }

  function openIssues(iso: string, id: string) {
    setDay(iso);
    setTagId(id);
    issueRef.current?.showModal();
  }

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>대시보드</h1>
          <p>{staffOptions ? "업무일지 태그 묶음 건수 · 전체 또는 직원" : "업무일지 태그 묶음 건수 · 본인"}</p>
        </div>
      </div>
      {denied && <p className={styles.warning}>{denied}</p>}
      {staffOptions && (
        <form className={styles.calJump} action="/erp/dashboard">
          <label>
            직원
            <select name="staff" aria-label="직원" defaultValue={selected} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
              <option value="">전체</option>
              {staffOptions.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <input type="hidden" name="month" value={month} />
        </form>
      )}
      <section className={styles.card}>
        <div className={styles.calTop}>
          <Link className={styles.button} href={dashboardPath(shiftMonth(month, -1), staffQuery)}>이전</Link>
          <h2>{monthTitle(month)}</h2>
          <form
            className={styles.calJump}
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const year = String(data.get("year") ?? "");
              const part = String(data.get("monthPart") ?? "").padStart(2, "0");
              router.push(dashboardPath(`${year}-${part}`, staffQuery));
            }}
          >
            <select name="year" aria-label="연" defaultValue={month.slice(0, 4)}>
              {years.map((year) => <option key={year}>{year}</option>)}
            </select>
            <select name="monthPart" aria-label="월" defaultValue={String(Number(month.slice(5)))}>
              {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
            </select>
            <button className={styles.button} type="submit">조회</button>
          </form>
          <Link className={styles.button} href={dashboardPath(shiftMonth(month, 1), staffQuery)}>다음</Link>
        </div>
        <div className={styles.calGrid}>
          {WEEK.map((name) => <div key={name} className={styles.calWd}>{name}</div>)}
          {cells.map((cell, index) => {
            if (!cell.iso) return <div key={`out-${index}`} className={`${styles.calDay} ${styles.calOut}`}><span>{cell.label}</span></div>;
            const iso = cell.iso;
            const rows = labels.filter((label) => label.workDate === iso);
            return (
              <div key={iso} className={styles.calDay} data-today={iso === today || undefined}>
                <button type="button" className={styles.calOpen} aria-label={`${cell.label}일`} onClick={() => openDay(iso)} />
                <span className={styles.calNum}>{cell.label}</span>
                {rows.slice(0, CELL_LIMIT).map((label) => (
                  <button key={label.id} type="button" className={styles.chip} style={{ background: label.color }} onClick={() => openIssues(iso, label.id)}>
                    {label.name} {label.count}
                  </button>
                ))}
                {rows.length > CELL_LIMIT && <span className={styles.calMore}>…</span>}
              </div>
            );
          })}
        </div>
      </section>

      <dialog ref={dayRef} className={styles.wide} onClick={(event) => { if (event.target === dayRef.current) dayRef.current?.close(); }}>
        <div className={styles.dlgHead}>
          <h2>{day ? dayTitle(day) : "대시보드"}</h2>
          <button type="button" className={styles.button} onClick={() => dayRef.current?.close()}>닫기</button>
        </div>
        <div className={styles.dlgBody}>
          <p className={styles.muted}>말줄임 없이 그날의 프로젝트와 건수가 보입니다.</p>
          <div className={styles.pick}>
            {dayLabels.length === 0 && <p className={styles.muted}>이슈 없음</p>}
            {dayLabels.map((label) => (
              <button key={label.id} type="button" className={styles.chip} style={{ background: label.color }} onClick={() => openIssues(label.workDate, label.id)}>
                {label.name} {label.count}
              </button>
            ))}
          </div>
        </div>
      </dialog>

      <dialog ref={issueRef} className={styles.sheet} onClick={(event) => { if (event.target === issueRef.current) issueRef.current?.close(); }}>
        <div className={styles.dlgHead}>
          <h2 style={{ color: issueTag?.color }}>{issueTag?.name ?? "프로젝트"}</h2>
          <button type="button" className={styles.button} onClick={() => issueRef.current?.close()}>닫기</button>
        </div>
        <div className={styles.dlgBody}>
          {issues.map((entry) => (
            <Link key={entry.id} className={styles.issueLink} href={journalPath(month, entry.staffId, entry.workDate)}>
              {entry.staffName} · {entry.body || "상세 문장 없음"}
            </Link>
          ))}
        </div>
      </dialog>
    </>
  );
}
