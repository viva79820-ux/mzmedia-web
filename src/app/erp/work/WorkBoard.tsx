"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { erpWorkPath, type ErpWorkFilters } from "@/lib/erp-schedule";
import styles from "../erp.module.css";

export type WorkRow = {
  id: string;
  name: string;
  title: string;
  tone: string;
  assignable: boolean;
};

export type WorkPerson = {
  id: string;
  name: string;
  roleLine: string;
  tone: string;
  monthCount: number;
  href: string;
  current: boolean;
};

export type WorkDay = {
  date: string;
  weekday: string;
  day: string;
  label: string;
  today: boolean;
  weekend: "" | "sat" | "sun";
};

export type WorkCard = {
  id: string;
  title: string;
  dueDate: string;
  assigneeId: string;
  projectName: string | null;
  status: string;
  statusLabel: string;
  tone: string;
  href: string;
  current: boolean;
};

type Assignee = { id: string; name: string; title: string };
type Option = { value: string; label: string };

type Props = {
  rows: WorkRow[];
  people: WorkPerson[];
  days: WorkDay[];
  cards: WorkCard[];
  team: boolean;
  assignees: Assignee[];
  projects: Option[];
  statuses: Option[];
  monthLabel: string;
  monthTotal: number;
  allHref: string;
  defaultDue: string;
  defaultAssigneeId: string;
  returnWeek?: string;
  filters: ErpWorkFilters;
  prevHref?: string;
  nextHref?: string;
  todayHref: string;
  weekendHref: string;
  weekendOn: boolean;
  range: string;
  scope: string;
  children?: ReactNode;
};

function isWeekendIso(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = new Date(`${iso}T00:00:00Z`);
  if (date.toISOString().slice(0, 10) !== iso) return false;
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export default function WorkBoard({
  rows,
  people,
  days,
  cards,
  team,
  assignees,
  projects,
  statuses,
  monthLabel,
  monthTotal,
  allHref,
  defaultDue,
  defaultAssigneeId,
  returnWeek,
  filters,
  prevHref,
  nextHref,
  todayHref,
  weekendHref,
  weekendOn,
  range,
  scope,
  children,
}: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [staffOpen, setStaffOpen] = useState(false);
  const [openKey, setOpenKey] = useState(0);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(defaultDue);
  const [assigneeId, setAssigneeId] = useState(defaultAssigneeId);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const weekCards = cards.filter((card) => card.dueDate);
  const doneCount = weekCards.filter((card) => card.status === "DONE").length;
  const undated = cards.filter((card) => !card.dueDate);
  const undatedCurrent = undated.some((card) => card.current);
  const picked = people.find((person) => person.current);

  useEffect(() => {
    if (!openKey) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    titleRef.current?.focus();
  }, [openKey]);

  function openAdd(due: string, assignee: string) {
    const nextAssignee = assignees.some((person) => person.id === assignee) ? assignee : defaultAssigneeId;
    setTitle("");
    setDueDate(due);
    setAssigneeId(nextAssignee);
    setError("");
    setOpenKey((key) => key + 1);
  }

  function cardsFor(personId: string, day: string) {
    return cards.filter((card) => card.assigneeId === personId && (card.dueDate ? card.dueDate.slice(0, 10) : "") === day);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError("업무명을 입력해 주세요.");
      titleRef.current?.focus();
      return;
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError("마감일은 YYYY-MM-DD로 입력해 주세요.");
      return;
    }
    setPending(true);
    setError("");
    const body: { title: string; dueDate: string; assigneeId?: string } = { title: trimmed, dueDate };
    if (team && assigneeId) body.assigneeId = assigneeId;
    let saved = false;
    try {
      const response = await fetch("/api/erp/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => null);
      const taskId = result?.task?.id;
      if (response.status === 201 && result?.ok === true && typeof taskId === "string" && taskId) {
        saved = true;
        const savedDue = typeof result.task.dueDate === "string" ? result.task.dueDate.slice(0, 10) : dueDate;
        const nextFilters = isWeekendIso(savedDue) ? { ...filters, weekend: true } : filters;
        dialogRef.current?.close();
        router.push(erpWorkPath(savedDue || returnWeek, taskId, nextFilters));
        router.refresh();
        return;
      }
      setError(typeof result?.message === "string" && result.message
        ? result.message
        : "업무를 추가하지 못했습니다. 다시 시도해 주세요.");
    } catch {
      setError("업무를 추가하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      if (!saved) setPending(false);
    }
  }

  const filterKey = `${filters.q ?? ""}\n${filters.status ?? ""}\n${filters.project ?? ""}`;

  return (
    <div className={styles.workLayout}>
      <aside className={styles.staffRail} data-open={staffOpen || undefined} aria-label="담당자">
        <button
          type="button"
          className={styles.staffToggle}
          aria-expanded={staffOpen}
          onClick={() => setStaffOpen((open) => !open)}
        >
          {staffOpen ? "담당자 닫기" : picked ? `담당자 · ${picked.name}` : "담당자 · 전체"}
        </button>
        <div className={styles.staffList}>
          <p className={styles.staffMonth}>{monthLabel} 담당자별 업무</p>
          {team && (
            <Link
              href={allHref}
              className={styles.staffLink}
              aria-current={!filters.assignee ? "page" : undefined}
              prefetch={false}
            >
              <span className={styles.whoMark} data-tone="none" aria-hidden="true">전</span>
              <span className={styles.staffText}><strong>전체 업무</strong></span>
              <em className={styles.staffCount}>{monthTotal}</em>
            </Link>
          )}
          <ul>
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  href={person.href}
                  className={styles.staffLink}
                  aria-current={person.current ? "page" : undefined}
                  prefetch={false}
                >
                  <span className={styles.whoMark} data-tone={person.tone} aria-hidden="true">{person.name.slice(0, 1)}</span>
                  <span className={styles.staffText}>
                    <strong>{person.name}</strong>
                    {person.roleLine ? <small>{person.roleLine}</small> : null}
                  </span>
                  <em className={styles.staffCount}>{person.monthCount}</em>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className={styles.workMain}>
        <div className={styles.workTop}>
          <div>
            <h1>업무일정표</h1>
            <p>왼쪽 숫자는 {monthLabel} 마감입니다. 표의 건수는 이번 주입니다.</p>
          </div>
          <div className={styles.workTools}>
            {team && (
              <form key={filterKey} className={styles.workFilters} method="get" action="/erp/work">
                {returnWeek ? <input type="hidden" name="week" value={returnWeek} /> : null}
                {weekendOn ? <input type="hidden" name="weekend" value="1" /> : null}
                {filters.assignee ? <input type="hidden" name="assignee" value={filters.assignee} /> : null}
                <input
                  name="q"
                  type="search"
                  defaultValue={filters.q ?? ""}
                  maxLength={80}
                  placeholder="업무·프로젝트 검색"
                  aria-label="업무 검색"
                />
                <select name="status" defaultValue={filters.status ?? ""} aria-label="상태">
                  <option value="">모든 상태</option>
                  {statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                </select>
                <select name="project" defaultValue={filters.project ?? ""} aria-label="프로젝트">
                  <option value="">전체 프로젝트</option>
                  {projects.map((project) => <option key={project.value} value={project.value}>{project.label}</option>)}
                </select>
                <button className={styles.button} type="submit">적용</button>
              </form>
            )}
            <button type="button" className={`${styles.button} ${styles.workAddButton}`} onClick={() => openAdd(defaultDue, defaultAssigneeId)}>
              업무 추가
            </button>
          </div>
        </div>
        <section className={`${styles.card} ${styles.boardPanel}`} aria-labelledby="erp-week-title">
          <div className={styles.boardBar}>
            <div className={styles.boardNav}>
              {prevHref && <Link className={styles.button} href={prevHref} aria-label="이전 주" prefetch={false}>‹</Link>}
              {nextHref && <Link className={styles.button} href={nextHref} aria-label="다음 주" prefetch={false}>›</Link>}
              <h2 id="erp-week-title">{range}</h2>
              <Link className={styles.button} href={todayHref} prefetch={false}>오늘</Link>
              <Link
                className={`${styles.button} ${weekendOn ? styles.toggleOn : ""}`}
                href={weekendHref}
                aria-pressed={weekendOn}
                prefetch={false}
              >
                주말 포함
              </Link>
            </div>
          </div>
          <div className={styles.boardSummary}>
            <p>주간 일정 <strong>{weekCards.length}건</strong>{scope ? <span> · {scope}</span> : null}</p>
            <p className={styles.weekDone}>
              <span>완료 {doneCount} / {weekCards.length}</span>
              <span className={styles.weekMeter} aria-hidden="true">
                <span style={{ width: `${weekCards.length ? (doneCount / weekCards.length) * 100 : 0}%` }} />
              </span>
            </p>
          </div>
          <details className={styles.undated} key={undated.find((card) => card.current)?.id ?? "shut"} open={undatedCurrent || undefined}>
            <summary>날짜 미정 {undated.length}건</summary>
            <div className={styles.undatedBody}>
              {rows.map((row) => {
                const loose = cardsFor(row.id, "");
                if (!loose.length && !row.assignable) return null;
                return (
                  <div key={row.id || "unassigned"} className={styles.undatedRow}>
                    <strong>{row.name}</strong>
                    {loose.map((card) => <CardView key={card.id} card={card} />)}
                    {row.assignable && (
                      <button type="button" className={styles.cellAdd} aria-label={`${row.name} 날짜 미정 업무 추가`} onClick={() => openAdd("", row.id || defaultAssigneeId)}>
                        +
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
          {rows.length ? (
            <div className={styles.boardScroll}>
              <table
                className={styles.boardTable}
                style={{ ["--cols" as string]: String(days.length) }}
                aria-label="주간 배정표"
              >
                <thead>
                  <tr>
                    <th scope="col">담당자</th>
                    {days.map((day) => (
                      <th key={day.date} scope="col" data-today={day.today || undefined} data-weekend={day.weekend || undefined}>
                        <span className={styles.dayHead}>
                          <span>{day.weekday}</span>
                          <time dateTime={day.date} className={day.today ? styles.todayNum : undefined}>{Number(day.day)}</time>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const count = days.reduce((sum, day) => sum + cardsFor(row.id, day.date).length, 0);
                    return (
                      <tr key={row.id || "unassigned"}>
                        <th scope="row">
                          <span className={styles.whoLine}>
                            <span className={styles.whoMark} data-tone={row.tone} aria-hidden="true">{row.name.slice(0, 1)}</span>
                            <span>
                              <strong>{row.name}</strong>
                              {row.title ? <small>{row.title}</small> : null}
                              <small>이번 주 {count}건</small>
                            </span>
                          </span>
                        </th>
                        {days.map((day) => (
                          <td key={day.date} data-today={day.today || undefined}>
                            <div className={styles.cellStack}>
                              {cardsFor(row.id, day.date).map((card) => <CardView key={card.id} card={card} />)}
                              {row.assignable && (
                                <button type="button" className={styles.cellAdd} aria-label={`${row.name} ${day.label} 업무 추가`} onClick={() => openAdd(day.date, row.id || defaultAssigneeId)}>
                                  +
                                </button>
                              )}
                            </div>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className={styles.muted}>표시할 담당자가 없습니다.</p>}
          <p className={styles.caption}>마감일 기준 · 서울 시간</p>
        </section>
        {children}
        <dialog
          ref={dialogRef}
          className={`${styles.sheet} ${styles.workAdd}`}
          aria-labelledby="work-add-title"
        >
          <div className={styles.dialogHead}>
            <h2 id="work-add-title">업무 추가</h2>
            <button type="button" className={styles.button} aria-label="닫기" onClick={() => dialogRef.current?.close()}>닫기</button>
          </div>
          <form className={styles.dialogBody} onSubmit={submit}>
            <label className={styles.field}>업무명
              <input
                ref={titleRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                autoComplete="off"
              />
            </label>
            <label className={styles.field}>마감일
              <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
              <span className={styles.muted}>비우면 날짜 미정입니다.</span>
            </label>
            {team && assignees.length > 0 && (
              <label className={styles.field}>담당자
                <select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                  {assignees.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}{person.title.trim() ? ` · ${person.title.trim()}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error ? <p className={styles.formError} role="alert">{error}</p> : null}
            <div className={styles.assignmentRow}>
              <button type="button" className={styles.button} onClick={() => dialogRef.current?.close()} disabled={pending}>취소</button>
              <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={pending}>
                {pending ? "저장 중…" : "추가"}
              </button>
            </div>
          </form>
        </dialog>
      </div>
    </div>
  );
}

function CardView({ card }: { card: WorkCard }) {
  return (
    <Link
      href={card.href}
      className={styles.boardCard}
      data-tone={card.tone}
      data-status={card.status}
      aria-current={card.current ? "true" : undefined}
      prefetch={false}
    >
      {card.projectName ? <span className={styles.cardProject}>{card.projectName}</span> : null}
      <strong>{card.title}</strong>
      <small>{card.statusLabel}</small>
    </Link>
  );
}
