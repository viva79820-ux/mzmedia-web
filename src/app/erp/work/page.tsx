import Link from "next/link";
import { seoulDateKey } from "@/lib/calendar";
import { readErpWork } from "@/lib/erp-read";
import { TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/os";
import styles from "../erp.module.css";

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseDay(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || value.length !== 10) return;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isFinite(date.getTime()) && isoDate(date) === value) return date;
}

function offsetDay(date: Date, offset: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + offset);
  return next;
}

function workPath(week?: string, task?: string) {
  const query = new URLSearchParams();
  if (week) query.set("week", week);
  if (task) query.set("task", task);
  return query.size ? `/erp/work?${query}` : "/erp/work";
}

export default async function ErpWorkPage({
  searchParams,
}: PageProps<"/erp/work">) {
  const query = await searchParams;
  const today = seoulDateKey();
  const requestedDay = parseDay(query.week);
  const anchor = requestedDay ?? new Date(`${today}T00:00:00Z`);
  const week = requestedDay && isoDate(requestedDay);
  const taskId = typeof query.task === "string" && /^[\w-]{1,128}$/.test(query.task) && !/\s/.test(query.task)
    ? query.task : undefined;
  const monday = offsetDay(anchor, -((anchor.getUTCDay() + 6) % 7));
  const days = weekdays.map((_, index) => isoDate(offsetDay(monday, index)));
  const nextWeek = isoDate(offsetDay(monday, 7));
  const { team, tasks } = await readErpWork(days[0], nextWeek, workPath(week, taskId));
  const planned = tasks.filter((task) => task.assignee && days.includes(task.dueDate.slice(0, 10)));
  const unplanned = tasks.filter((task) => !task.assignee || !task.dueDate);
  const selected = tasks.find((task) => task.id === taskId) ?? planned[0] ?? unplanned[0];
  const stats = [
    ["이번 조회 주 업무", planned.length],
    ["진행 중", planned.filter((task) => task.status === "IN_PROGRESS").length],
    ["검수", planned.filter((task) => task.status === "REVIEW").length],
    [team ? "미배정·날짜 미정" : "날짜 미정", unplanned.length],
  ] as const;

  function taskLink(task: (typeof tasks)[number]) {
    return (
      <Link
        key={task.id}
        href={workPath(week, task.id)}
        className={styles.task}
        aria-current={selected?.id === task.id ? "true" : undefined}
        data-status={task.status}
        prefetch={false}
      >
        <strong>{task.title}</strong>
        <small>{task.assignee?.name ?? "미배정"} · {TASK_STATUS_LABEL[task.status]}</small>
      </Link>
    );
  }

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>업무일정표</h1>
          <p>{team ? "팀 업무와 마감 일정" : "내 배정 업무와 마감 일정"}</p>
        </div>
      </div>
      <div className={styles.stats}>
        {stats.map(([label, count]) => (
          <div className={`${styles.card} ${styles.stat}`} key={label}>
            <span>{label}</span><strong>{count}</strong>
          </div>
        ))}
      </div>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.card} aria-labelledby="erp-week-title">
            <div className={styles.cardHeader}>
              <h2 id="erp-week-title">{days[0]} – {days[6]}</h2>
              <div className={styles.controls}>
                <Link className={styles.button} href={workPath(isoDate(offsetDay(monday, -7)))} aria-label="이전 주">‹</Link>
                <Link className={styles.button} href="/erp/work">오늘</Link>
                <Link className={styles.button} href={workPath(nextWeek)} aria-label="다음 주">›</Link>
              </div>
            </div>
            <div className={styles.scroll}>
              <div className={styles.week}>
                {days.map((day, index) => (
                  <div key={day} className={styles.day} data-today={day === today || undefined}>
                    <h3>{weekdays[index]} <time dateTime={day}>{Number(day.slice(-2))}</time></h3>
                    <div className={styles.dayTasks}>{planned.filter((task) => task.dueDate.startsWith(day)).map(taskLink)}</div>
                  </div>
                ))}
              </div>
            </div>
            <p className={styles.caption}>{planned.length ? "마감일 기준 · 서울 시간" : "이 주에 마감하는 배정 업무가 없습니다."}</p>
          </section>
          <section className={`${styles.card} ${styles.padded}`}>
            <h2>{team ? "미배정·날짜 미정" : "날짜 미정"}</h2>
            {unplanned.length ? <div className={styles.stack}>{unplanned.map(taskLink)}</div>
              : <p className={styles.muted}>표시할 업무가 없습니다.</p>}
          </section>
        </div>
        <section className={`${styles.card} ${styles.padded}`}>
          <h2>업무 상세</h2>
          {selected ? (
            <>
              <p className={styles.summary}>{selected.title}</p>
              <dl className={styles.facts}>
                <div><dt>담당자</dt><dd>{selected.assignee?.name ?? "미배정"}</dd></div>
                <div><dt>상태</dt><dd>{TASK_STATUS_LABEL[selected.status]}</dd></div>
                <div><dt>시작일</dt><dd>{selected.startDate || "미정"}</dd></div>
                <div><dt>마감일</dt><dd>{selected.dueDate || "미정"}</dd></div>
                <div><dt>우선순위</dt><dd>{TASK_PRIORITY_LABEL[selected.priority]}</dd></div>
              </dl>
            </>
          ) : <p className={styles.muted}>표시할 업무가 없습니다.</p>}
        </section>
      </div>
    </>
  );
}
