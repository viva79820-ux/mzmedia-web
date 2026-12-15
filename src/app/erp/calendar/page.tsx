import Link from "next/link";
import { SCHEDULES, WAIVER_START, formatHours, monthCells, seoulDate, shiftMonth } from "@/lib/erp-attendance-calc";
import { erpAttendanceInput, readCalendar } from "@/lib/erp-attendance";
import { pageAllowed } from "@/lib/erp-access";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "../erp.module.css";
import {
  Avatar,
  BreakForm,
  ClockButtons,
  CorrectForm,
  DayDialog,
  DecideButtons,
  PhotoForm,
  RequestForm,
  WaiverButton,
} from "./AttendanceForms";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function monthOf(query: { month?: string; y?: string; m?: string }, today: string) {
  const fromParts = query.y && query.m ? `${query.y}-${query.m}` : "";
  const value = /^\d{4}-(0[1-9]|1[0-2])$/.test(fromParts) ? fromParts : query.month;
  if (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= "2000-01" && value <= "2100-12") {
    return value;
  }
  return today.slice(0, 7);
}

function breakText(entry: {
  schedule: "FULL" | "AM" | "PM";
  waiverApplied: boolean;
  breakStart: string;
  breakEnd: string;
  breakMinutes: number;
}) {
  if (entry.waiverApplied) return "휴게 미이용 0분";
  if (entry.breakStart && entry.breakEnd) return `실제 휴게 ${entry.breakStart}–${entry.breakEnd} (${entry.breakMinutes}분)`;
  if (entry.schedule === "FULL") return `부여 휴게 ${SCHEDULES.FULL.breakLabel} (${entry.breakMinutes}분)`;
  return entry.breakMinutes > 0 ? `휴게 ${entry.breakMinutes}분` : "휴게 기록 없음";
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; day?: string; y?: string; m?: string }>;
}) {
  const staff = await requireErpStaff("/erp/calendar");
  const query = await searchParams;
  const today = seoulDate();
  const month = monthOf(query, today);
  const data = await readCalendar(staff, month);
  const attendanceInput = erpAttendanceInput();
  const monthHasAttendance = data.entries.some((entry) => entry.workDate.startsWith(month));
  const legacyRecord = !attendanceInput && monthHasAttendance;
  const rowText = (line: string) => (legacyRecord ? `${line} · 기존 ERP 근태 기록` : line);
  const selfStatus = !data.self || attendanceInput || data.self.openWorkDate || data.self.todayEntry || data.self.status === "휴가"
    ? data.self?.status ?? ""
    : "미연동";
  const legacyToday = !attendanceInput && selfStatus !== "휴가" && selfStatus !== "미연동" && Boolean(data.self?.todayEntry || data.self?.openWorkDate);
  const [year, mon] = month.split("-");
  const closeHref = `/erp/calendar?month=${month}`;
  const day = typeof query.day === "string" && query.day.startsWith(`${month}-`) ? query.day : "";
  const selected = day ? data.entries.filter((entry) => entry.workDate === day) : [];
  const owner = staff.role === "SUPER_ADMIN";
  const canAskLeave = !owner && await pageAllowed(staff.role, "/erp/approvals");
  const years = [Number(year) - 1, Number(year), Number(year) + 1];

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>근태 달력</h1>
          <p>{year}년 {Number(mon)}월 · {data.team ? "전 직원" : "본인 근태"}</p>
          {!attendanceInput && <p>출퇴근 기록은 가치업에서 확인해 주세요.</p>}
        </div>
      </div>
      {data.self && (
        <article className={`${styles.card} ${styles.me}`}>
          <div className={styles.meMain}>
            <Avatar name={data.self.name} url={data.self.photoUrl} />
            <div>
              <strong>{data.self.name}{data.self.title ? ` · ${data.self.title}` : ""}</strong>
              <p className={styles.muted}>{data.self.email}</p>
              <p className={styles.muted}>{data.self.scheduleLabel}</p>
              <p>오늘 상태 <span className={`${styles.badge} ${selfStatus === "로그인" ? styles.badgeIn : selfStatus === "휴가" ? styles.badgeLeave : styles.badgeOut}`}>{selfStatus}</span>
                {data.self.openWorkDate && data.self.openWorkDate !== data.today ? ` · ${data.self.openWorkDate} 미퇴근` : ""}
                {legacyToday ? " · 기존 ERP 근태 기록" : ""}
              </p>
            </div>
          </div>
          <div className={styles.stack}>
            {attendanceInput && <ClockButtons canIn={data.self.canIn} canOut={data.self.canOut} />}
            <PhotoForm photoUrl={data.self.photoUrl} />
          </div>
        </article>
      )}
      <article className={styles.card}>
        <div className={styles.monthHead}>
          <Link className={styles.button} href={`/erp/calendar?month=${shiftMonth(month, -1)}`}>이전</Link>
          <h2>{year}년 {Number(mon)}월</h2>
          <form className={styles.controls} action="/erp/calendar" method="get">
            <select name="y" aria-label="연" defaultValue={year}>
              {years.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select name="m" aria-label="월" defaultValue={mon}>
              {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((item) => (
                <option key={item} value={item}>{Number(item)}</option>
              ))}
            </select>
            <button className={styles.button} type="submit">조회</button>
            <Link className={styles.button} href={`/erp/calendar?month=${shiftMonth(month, 1)}`}>다음</Link>
          </form>
        </div>
        <div className={styles.scroll}>
          <div className={styles.weekdays}>
            {WEEKDAYS.map((name) => <div key={name} className={styles.weekday}>{name}</div>)}
          </div>
          <div className={styles.monthGrid}>
            {monthCells(month).map((cell, index) => {
              if (!cell.date) return <div key={`pad-${index}`} className={styles.dayPad} />;
              const lines = [
                ...data.entries.filter((entry) => entry.workDate === cell.date).map((entry) => ({ key: entry.id, text: rowText(entry.line) })),
                ...data.leaves.filter((mark) => mark.workDate === cell.date).map((mark) => ({ key: mark.id, text: `${mark.name} · 휴가` })),
              ];
              const shown = lines.slice(0, 3);
              return (
                <Link
                  key={cell.date}
                  className={styles.dayLink}
                  href={`/erp/calendar?month=${month}&day=${cell.date}`}
                  data-today={cell.date === data.today ? "" : undefined}
                  aria-label={`${cell.day}일`}
                >
                  <span className={styles.dayNum}>{cell.day}</span>
                  {shown.map((entry) => <span key={entry.key} className={styles.line}>{entry.text}</span>)}
                  {lines.length > shown.length && <span className={styles.more}>… {lines.length - shown.length}줄</span>}
                </Link>
              );
            })}
          </div>
        </div>
        <p className={styles.caption}>{attendanceInput ? `이 달 완료 합계 ${formatHours(data.completedMinutes)}시간. 미퇴근은 합계에서 뺍니다.` : legacyRecord ? `기존 ERP 근태 기록 · 이 달 완료 합계 ${formatHours(data.completedMinutes)}시간. 미퇴근은 합계에서 뺍니다.` : "이 달 근로시간 미연동"}</p>
      </article>
      {day && (
        <DayDialog
          closeHref={closeHref}
          title={`${Number(mon)}월 ${Number(day.slice(-2))}일`}
          leaveHref={canAskLeave ? `/erp/approvals?date=${day}` : undefined}
        >
          {selected.length === 0 && data.leaves.every((mark) => mark.workDate !== day) && <p className={styles.muted}>{attendanceInput ? "기록 없음" : "미연동"}</p>}
          {data.leaves.filter((mark) => mark.workDate === day).map((mark) => (
            <section key={mark.id} className={styles.personBlock}>
              <p>{mark.name} · 휴가</p>
              {mark.reason ? <p className={styles.muted}>사유 {mark.reason}</p> : null}
              {mark.documentId ? <Link href={`/erp/approvals/list/${mark.documentId}`}>결재 문서</Link> : null}
            </section>
          ))}
          {selected.map((entry) => {
            const mine = entry.staffId === staff.id;
            const part = entry.schedule === "AM" || entry.schedule === "PM";
            return (
              <section key={entry.id} className={styles.personBlock}>
                <p>{rowText(entry.line)}</p>
                <p className={styles.muted}>예정 {SCHEDULES[entry.schedule].start}–{SCHEDULES[entry.schedule].end} · {breakText(entry)} · 근로 {formatHours(entry.workMinutes)}시간</p>
                {entry.open && <p className={styles.warning}>미퇴근 · 완료 합계에서 빠져 있습니다.</p>}
                {entry.needsReview && <p className={styles.warning}>{entry.reviewReason}. 출퇴근 기록은 그대로 둡니다.</p>}
                {attendanceInput && owner && (
                  <CorrectForm dayId={entry.id} start={entry.inValue} end={entry.outValue} breakMinutes={entry.breakMinutes} />
                )}
                {attendanceInput && mine && !owner && <RequestForm dayId={entry.id} start={entry.inValue} end={entry.outValue} />}
                {attendanceInput && mine && part && <BreakForm dayId={entry.id} start={entry.breakStart} end={entry.breakEnd} />}
                {attendanceInput && mine && part && entry.open && entry.workDate >= WAIVER_START && entry.workDate === data.today && (
                  <WaiverButton workDate={entry.workDate} active={entry.waiverActive} requestedAt={entry.waiverAt} />
                )}
                {entry.corrections.length > 0 && (
                  <ul className={styles.timeline}>
                    {entry.corrections.map((correction) => (
                      <li key={correction.id}>
                        <span>{correction.summary}</span>
                        {attendanceInput && owner && correction.pending && <DecideButtons correctionId={correction.id} />}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </DayDialog>
      )}
    </>
  );
}
