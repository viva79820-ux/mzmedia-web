import Link from "next/link";
import { seoulDateKey } from "@/lib/calendar";
import type { TaskReviewAction, TaskStatus } from "@/generated/prisma/client";
import { readErpReviewerCandidates, readErpTaskHistory, readErpWork } from "@/lib/erp-read";
import {
  canChangeErpReviewer,
  erpReviewActions,
  erpWorkPath,
  hasErpReviewer,
  isErpRevision,
  isErpReviewerChangeState,
  parseErpDay,
} from "@/lib/erp-schedule";
import { TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/os";
import styles from "../erp.module.css";
import TaskReviewForm from "./TaskReviewForm";
import TaskReviewerForm from "./TaskReviewerForm";

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
const REVIEW_ACTION_LABEL: Record<TaskReviewAction, string> = {
  SUBMIT: "결과 제출·검수 요청",
  REQUEST_CHANGES: "수정 요청",
  APPROVE: "승인 완료",
  CHANGE_REVIEWER: "검수자 변경",
};
const stamp = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
  hour12: false,
});

function statusLabel(task: { status: TaskStatus; lastAction: TaskReviewAction | null }) {
  return isErpRevision(task) ? `${TASK_STATUS_LABEL[task.status]} · 수정 요청` : TASK_STATUS_LABEL[task.status];
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function offsetDay(date: Date, offset: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + offset);
  return next;
}

export default async function ErpWorkPage({
  searchParams,
}: PageProps<"/erp/work">) {
  const query = await searchParams;
  const today = seoulDateKey();
  const requestedDay = parseErpDay(query.week);
  const anchor = requestedDay ?? new Date(`${today}T00:00:00Z`);
  const week = requestedDay && isoDate(requestedDay);
  const taskId = typeof query.task === "string" && /^[\w-]{1,128}$/.test(query.task) && !/\s/.test(query.task)
    ? query.task : undefined;
  const monday = offsetDay(anchor, -((anchor.getUTCDay() + 6) % 7));
  const days = weekdays.map((_, index) => {
    const day = offsetDay(monday, index);
    return day.getUTCFullYear() > 9999 ? undefined : isoDate(day);
  });
  const previousWeek = isoDate(offsetDay(monday, -7));
  const nextMonday = offsetDay(monday, 7);
  const nextWeek = nextMonday.getUTCFullYear() <= 9999 ? isoDate(nextMonday) : undefined;
  const { team, staff, tasks } = await readErpWork(isoDate(monday), nextWeek ?? "9999-12-32", erpWorkPath(week, taskId));
  const planned = tasks.filter((task) => task.assignee && days.includes(task.dueDate.slice(0, 10)));
  const unplanned = tasks.filter((task) => !task.assignee || !task.dueDate);
  const selected = tasks.find((task) => task.id === taskId) ?? planned[0] ?? unplanned[0];
  const history = selected?.linked ? await readErpTaskHistory(selected.id) : [];
  const actions = selected ? erpReviewActions(staff, selected) : [];
  const openReview = selected?.linked && isErpReviewerChangeState(selected);
  const changeReviewer = openReview && canChangeErpReviewer(staff, selected);
  const reviewerBlocked = openReview && !hasErpReviewer(selected);
  const reviewerCandidates = changeReviewer
    ? (await readErpReviewerCandidates()).filter((candidate) => candidate.id !== selected.reviewerId) : [];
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
        href={erpWorkPath(week, task.id)}
        className={styles.task}
        aria-current={selected?.id === task.id ? "true" : undefined}
        data-status={task.status}
        data-revision={isErpRevision(task) || undefined}
        prefetch={false}
      >
        <strong>{task.title}</strong>
        <small>{task.assignee?.name ?? "미배정"} · {statusLabel(task)}</small>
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
              <h2 id="erp-week-title">{days[0]} – {days.filter(Boolean).at(-1)}</h2>
              <div className={styles.controls}>
                {parseErpDay(previousWeek) && <Link className={styles.button} href={erpWorkPath(previousWeek)} aria-label="이전 주">‹</Link>}
                <Link className={styles.button} href="/erp/work">오늘</Link>
                {nextWeek && <Link className={styles.button} href={erpWorkPath(nextWeek)} aria-label="다음 주">›</Link>}
              </div>
            </div>
            <div className={styles.scroll}>
              <div className={styles.week}>
                {days.map((day, index) => day ? (
                  <div key={day} className={styles.day} data-today={day === today || undefined}>
                    <h3>{weekdays[index]} <time dateTime={day}>{Number(day.slice(-2))}</time></h3>
                    <div className={styles.dayTasks}>{planned.filter((task) => task.dueDate.startsWith(day)).map(taskLink)}</div>
                  </div>
                ) : <div key={weekdays[index]} className={styles.day} />)}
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
                {(selected.linked || selected.reviewer) && (
                  <div><dt>검수자</dt><dd>
                    {selected.reviewer ? selected.reviewer.name : "미지정"}{selected.reviewer && !selected.reviewer.active && " (비활성)"}
                  </dd></div>
                )}
                <div><dt>상태</dt><dd>{statusLabel(selected)}</dd></div>
                <div><dt>시작일</dt><dd>{selected.startDate || "미정"}</dd></div>
                <div><dt>마감일</dt><dd>{selected.dueDate || "미정"}</dd></div>
                <div><dt>우선순위</dt><dd>{TASK_PRIORITY_LABEL[selected.priority]}</dd></div>
              </dl>
              {selected.sourceId && (
                <Link className={styles.textLink} href={`/erp/estimates/${selected.sourceId}`}>원본 견적 보기</Link>
              )}
              {(selected.linked || selected.resultNote) && (
                <div className={styles.message}>
                  <h3>제출 결과</h3>
                  <p>{selected.resultNote || "제출된 결과가 없습니다."}</p>
                </div>
              )}
              {selected.linked && (
                <div className={styles.message}>
                  <h3>업무 이력</h3>
                  {history.length ? (
                    <ol className={styles.timeline}>
                      {history.map((event) => (
                        <li key={event.id}>
                          <strong>{event.staff?.name ?? "삭제된 직원"} · {REVIEW_ACTION_LABEL[event.action]}</strong>
                          <time dateTime={event.createdAt.toISOString()}>{stamp.format(event.createdAt)}</time>
                          {event.body && <p>{event.body}</p>}
                        </li>
                      ))}
                    </ol>
                  ) : <p className={styles.muted}>아직 기록이 없습니다.</p>}
                </div>
              )}
              {reviewerBlocked && (
                <p className={styles.warning} role="alert">
                  검수자가 활성 대표·PM이 아니어서 결과 제출과 검수가 멈춰 있습니다.{" "}
                  {changeReviewer ? "아래에서 활성 대표·PM으로 검수자를 변경해 주세요." : "대표·PM에게 검수자 변경을 요청해 주세요."}
                </p>
              )}
              {changeReviewer && (
                <TaskReviewerForm key={`reviewer-${selected.id}`} taskId={selected.id} lastSeq={selected.lastSeq} candidates={reviewerCandidates} />
              )}
              {selected.linked && <TaskReviewForm key={selected.id} taskId={selected.id} lastSeq={selected.lastSeq} actions={actions} />}
            </>
          ) : <p className={styles.muted}>표시할 업무가 없습니다.</p>}
        </section>
      </div>
    </>
  );
}
