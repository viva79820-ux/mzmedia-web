import Link from "next/link";
import { seoulDateKey } from "@/lib/calendar";
import type { TaskReviewAction, TaskStatus } from "@/generated/prisma/client";
import { readErpReviewerCandidates, readErpTaskHistory, readErpWork } from "@/lib/erp-read";
import {
  canChangeErpReviewer,
  erpReviewActions,
  erpStaffTone,
  erpWorkPath,
  hasErpReviewer,
  isErpRevision,
  isErpReviewerChangeState,
  parseErpDay,
  type ErpWorkFilters,
} from "@/lib/erp-schedule";
import { TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/os";
import styles from "../erp.module.css";
import TaskReviewForm from "./TaskReviewForm";
import TaskReviewerForm from "./TaskReviewerForm";
import WorkBoard, { type WorkCard, type WorkDay, type WorkRow } from "./WorkBoard";

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
const STATUSES = Object.keys(TASK_STATUS_LABEL) as TaskStatus[];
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

function koDate(iso: string) {
  return `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;
}

function one(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

type LoadedTask = Awaited<ReturnType<typeof readErpWork>>["tasks"][number];

function placeTask(task: LoadedTask, visibleDays: string[], weekDays: Set<string>) {
  if (!task.dueDate) return "undated" as const;
  const day = task.dueDate.slice(0, 10);
  if (visibleDays.includes(day)) return "day" as const;
  if (!task.assigneeId && !weekDays.has(day)) return "outside" as const;
  return "hidden" as const;
}

export default async function ErpWorkPage({
  searchParams,
}: PageProps<"/erp/work">) {
  const query = await searchParams;
  const today = seoulDateKey();
  const requestedDay = parseErpDay(query.week);
  const anchor = requestedDay ?? new Date(`${today}T00:00:00Z`);
  const week = requestedDay ? isoDate(requestedDay) : undefined;
  const taskId = typeof query.task === "string" && /^[\w-]{1,128}$/.test(query.task) && !/\s/.test(query.task)
    ? query.task : undefined;
  const weekend = query.weekend === "1";
  const monday = offsetDay(anchor, -((anchor.getUTCDay() + 6) % 7));
  const allDays = weekdays.map((_, index) => {
    const day = offsetDay(monday, index);
    return day.getUTCFullYear() > 9999 ? undefined : isoDate(day);
  });
  const visibleDays = allDays.slice(0, weekend ? 7 : 5).filter((day): day is string => Boolean(day));
  const weekDays = new Set(allDays.filter((day): day is string => Boolean(day)));
  const previousWeek = isoDate(offsetDay(monday, -7));
  const nextMonday = offsetDay(monday, 7);
  const nextWeek = nextMonday.getUTCFullYear() <= 9999 ? isoDate(nextMonday) : undefined;
  const { team, staff, assignees, viewerTitle, tasks } = await readErpWork(
    isoDate(monday),
    nextWeek ?? "9999-12-32",
    erpWorkPath(week, taskId, weekend ? { weekend: true } : undefined),
  );
  const projects = [...new Map(tasks.flatMap((task) => task.project ? [[task.project.id, task.project.name] as const] : [])).entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((left, right) => left.name.localeCompare(right.name, "ko"));
  const assigneeIds = new Set(assignees.map((person) => person.id));
  const projectIds = new Set(projects.map((project) => project.id));
  const statusQuery = one(query.status);
  const search = one(query.q)?.trim().slice(0, 80);
  const assigneeQuery = one(query.assignee);
  const projectQuery = one(query.project);
  const filters: ErpWorkFilters = {
    weekend: weekend || undefined,
    ...(team ? {
      assignee: assigneeQuery && assigneeIds.has(assigneeQuery) ? assigneeQuery : undefined,
      project: projectQuery && projectIds.has(projectQuery) ? projectQuery : undefined,
      status: statusQuery && STATUSES.includes(statusQuery as TaskStatus) ? statusQuery : undefined,
      q: search || undefined,
    } : {}),
  };
  const needle = filters.q?.toLocaleLowerCase("ko");
  const filtered = tasks.filter((task) => {
    if (filters.assignee && task.assigneeId !== filters.assignee) return false;
    if (filters.project && task.project?.id !== filters.project) return false;
    if (filters.status && task.status !== filters.status) return false;
    if (needle && !`${task.title}\n${task.project?.name ?? ""}`.toLocaleLowerCase("ko").includes(needle)) return false;
    return true;
  });
  const visibleTasks = filtered.filter((task) => placeTask(task, visibleDays, weekDays) !== "hidden");
  const selected = visibleTasks.find((task) => task.id === taskId)
    ?? filtered.find((task) => task.id === taskId)
    ?? visibleTasks.find((task) => placeTask(task, visibleDays, weekDays) === "day")
    ?? visibleTasks.find((task) => placeTask(task, visibleDays, weekDays) === "undated")
    ?? visibleTasks[0];
  const boardTasks = filtered.filter((task) => {
    const place = placeTask(task, visibleDays, weekDays);
    return place === "day" || place === "undated";
  });
  const outside = filtered.filter((task) => placeTask(task, visibleDays, weekDays) === "outside");
  const rows: WorkRow[] = team
    ? (filters.assignee
      ? assignees.filter((person) => person.id === filters.assignee)
      : [
        ...assignees,
        ...[...new Map(tasks.flatMap((task) => {
          if (!task.assigneeId || assigneeIds.has(task.assigneeId) || !task.assignee) return [];
          return [[task.assigneeId, { id: task.assigneeId, name: task.assignee.name, title: task.assignee.title }] as const];
        })).values()].sort((left, right) => left.name.localeCompare(right.name, "ko")),
      ]).map((person) => ({
        id: person.id,
        name: person.name,
        title: person.title.trim(),
        tone: erpStaffTone(person.id),
        assignable: assigneeIds.has(person.id),
      }))
    : [{
      id: staff.id,
      name: staff.name,
      title: viewerTitle.trim(),
      tone: erpStaffTone(staff.id),
      assignable: true,
    }];
  if (team && !filters.assignee && tasks.some((task) => !task.assigneeId && (!task.dueDate || weekDays.has(task.dueDate.slice(0, 10))))) {
    rows.push({ id: "", name: "미배정", title: "", tone: "none", assignable: true });
  }
  const days: WorkDay[] = visibleDays.map((date) => {
    const index = allDays.indexOf(date);
    return {
      date,
      weekday: weekdays[index] ?? "",
      day: date.slice(8, 10),
      label: koDate(date),
      today: date === today,
      weekend: index === 5 ? "sat" : index === 6 ? "sun" : "",
    };
  });
  const cards: WorkCard[] = boardTasks.map((task) => ({
    id: task.id,
    title: task.title,
    dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
    assigneeId: task.assigneeId ?? "",
    projectName: task.project?.name.trim() ? task.project.name : null,
    status: task.status,
    statusLabel: statusLabel(task),
    tone: task.assigneeId ? erpStaffTone(task.assigneeId) : "none",
    href: erpWorkPath(week, task.id, filters),
    current: task.id === selected?.id,
  }));
  const datedCount = cards.filter((card) => card.dueDate).length;
  const undatedCount = cards.filter((card) => !card.dueDate).length;
  const who = !team ? staff.name : filters.assignee ? rows[0]?.name ?? "담당자" : "전체 담당자";
  const summary = `${who} · 주간 일정 ${datedCount}건 · 날짜 미정 ${undatedCount}건`;
  const defaultDue = visibleDays.includes(today) ? today : visibleDays[0] ?? "";
  const defaultAssigneeId = filters.assignee
    || assignees.find((person) => person.id === staff.id)?.id
    || assignees[0]?.id
    || "";
  const todayWeekend = [0, 6].includes(new Date(`${today}T00:00:00Z`).getUTCDay());
  const todayFilters = todayWeekend ? { ...filters, weekend: true } : filters;
  const range = visibleDays.length ? `${koDate(visibleDays[0])} – ${koDate(visibleDays[visibleDays.length - 1])}` : "";
  const history = selected?.linked ? await readErpTaskHistory(selected.id) : [];
  const actions = selected ? erpReviewActions(staff, selected) : [];
  const openReview = selected?.linked && isErpReviewerChangeState(selected);
  const changeReviewer = openReview && canChangeErpReviewer(staff, selected);
  const reviewerBlocked = openReview && !hasErpReviewer(selected);
  const reviewerCandidates = changeReviewer
    ? (await readErpReviewerCandidates()).filter((candidate) => candidate.id !== selected.reviewerId) : [];

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>업무일정표</h1>
          <p>{team ? "담당자와 날짜로 보는 주간 배정" : "내 배정 업무와 마감 일정"}</p>
        </div>
      </div>
      {team && (
        <form className={styles.boardFilters} method="get" action="/erp/work">
          {week ? <input type="hidden" name="week" value={week} /> : null}
          {weekend ? <input type="hidden" name="weekend" value="1" /> : null}
          <label>업무 검색
            <input name="q" type="search" defaultValue={filters.q ?? ""} maxLength={80} />
          </label>
          <label>담당자
            <select name="assignee" defaultValue={filters.assignee ?? ""}>
              <option value="">전체 담당자</option>
              {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label>프로젝트
            <select name="project" defaultValue={filters.project ?? ""}>
              <option value="">전체 프로젝트</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          <label>상태
            <select name="status" defaultValue={filters.status ?? ""}>
              <option value="">모든 상태</option>
              {STATUSES.map((status) => <option key={status} value={status}>{TASK_STATUS_LABEL[status]}</option>)}
            </select>
          </label>
          <button className={styles.button} type="submit">적용</button>
        </form>
      )}
      <section className={`${styles.card} ${styles.boardPanel}`} aria-labelledby="erp-week-title">
        <WorkBoard
          rows={rows}
          days={days}
          cards={cards}
          summary={summary}
          team={team}
          assignees={assignees}
          defaultDue={defaultDue}
          defaultAssigneeId={defaultAssigneeId}
          returnWeek={week}
          filters={filters}
          prevHref={parseErpDay(previousWeek) ? erpWorkPath(previousWeek, undefined, filters) : undefined}
          nextHref={nextWeek ? erpWorkPath(nextWeek, undefined, filters) : undefined}
          todayHref={erpWorkPath(undefined, undefined, todayFilters)}
          weekendHref={erpWorkPath(week, taskId, { ...filters, weekend: !weekend })}
          weekendOn={weekend}
          range={range}
        />
        {outside.length > 0 && (
          <div className={styles.outside}>
            <h3>다른 주 미배정</h3>
            <div className={styles.stack}>
              {outside.map((task) => (
                <Link
                  key={task.id}
                  href={erpWorkPath(task.dueDate.slice(0, 10), task.id, filters)}
                  className={styles.task}
                  aria-current={selected?.id === task.id ? "true" : undefined}
                  prefetch={false}
                >
                  <strong>{task.title}</strong>
                  <small>{task.dueDate.slice(0, 10)} · {statusLabel(task)}</small>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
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
              {selected.project && <div><dt>프로젝트</dt><dd>{selected.project.name}</dd></div>}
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
    </>
  );
}
