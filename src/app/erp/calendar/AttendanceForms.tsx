"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import styles from "../erp.module.css";

async function post(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await response.json().catch(() => ({}))) as { message?: string };
  return { ok: response.ok, status: response.status, message: result.message ?? "저장하지 못했습니다." };
}

function useSave(url: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function send(body: Record<string, unknown>) {
    if (pending) return;
    setPending(true);
    try {
      const result = await post(url, body);
      setFeedback({ text: result.message, error: !result.ok });
      if (result.ok || result.status === 409) router.refresh();
    } catch {
      setFeedback({ text: "저장하지 못했습니다.", error: true });
    } finally {
      setPending(false);
    }
  }

  return { pending, feedback, send };
}

function Note({ feedback }: { feedback?: { text: string; error: boolean } }) {
  if (!feedback) return null;
  return <p className={feedback.error ? styles.formError : styles.muted}>{feedback.text}</p>;
}

export function Avatar({ name, url, large }: { name: string; url: string; large?: boolean }) {
  const [failed, setFailed] = useState(!url);
  const className = large ? styles.avatarLg : styles.avatar;
  if (failed) return <span className={className}>{name.trim().slice(0, 1) || "?"}</span>;
  // Arbitrary https address: the optimizer has no host list for it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={url} alt="" onError={() => setFailed(true)} />;
}

export function ClockButtons({ canIn, canOut }: { canIn: boolean; canOut: boolean }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  return (
    <div className={styles.actions}>
      <button className={styles.button} type="button" disabled={!canIn || pending} onClick={() => send({ action: "in" })}>출근</button>
      <button className={`${styles.button} ${styles.primary}`} type="button" disabled={!canOut || pending} onClick={() => send({ action: "out" })}>퇴근</button>
      <Note feedback={feedback} />
    </div>
  );
}

export function PhotoForm({ photoUrl }: { photoUrl: string }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const photo = String(new FormData(event.currentTarget).get("photoUrl") ?? "");
    send({ action: "photo", photoUrl: photo }).catch(() => undefined);
  }
  return (
    <form className={styles.assignmentRow} onSubmit={onSubmit}>
      <label>사진 주소
        <input name="photoUrl" defaultValue={photoUrl} placeholder="https://" maxLength={400} />
      </label>
      <button className={styles.button} type="submit" disabled={pending}>사진 저장</button>
      <Note feedback={feedback} />
    </form>
  );
}

export function DayDialog({
  closeHref,
  title,
  leaveHref,
  children,
}: {
  closeHref: string;
  title: string;
  leaveHref?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, [title]);
  return (
    <dialog ref={ref} className={styles.wide} onClose={() => router.push(closeHref)}>
      <div className={styles.dialogHead}>
        <h2>{title}</h2>
        <div className={styles.dialogTools}>
          {leaveHref ? (
            <button
              type="button"
              className={styles.button}
              aria-expanded={ask}
              aria-label="휴가 신청 열기"
              onClick={() => setAsk((open) => !open)}
            >
              +
            </button>
          ) : null}
          <a className={styles.button} href={closeHref}>닫기</a>
        </div>
      </div>
      {leaveHref && ask ? (
        <div className={styles.leaveAsk}>
          <a className={`${styles.button} ${styles.primary}`} href={leaveHref}>휴가신청</a>
        </div>
      ) : null}
      <div className={styles.dialogBody}>{children}</div>
    </dialog>
  );
}

export function BreakForm({ dayId, start, end }: { dayId: string; start: string; end: string }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    send({ action: "break", dayId, start: String(form.get("start") ?? ""), end: String(form.get("end") ?? "") }).catch(() => undefined);
  }
  return (
    <form className={styles.assignmentRow} onSubmit={onSubmit}>
      <label>실제 휴게 시작<input name="start" type="time" defaultValue={start} required /></label>
      <label>끝<input name="end" type="time" defaultValue={end} required /></label>
      <button className={styles.button} type="submit" disabled={pending}>휴게 기록</button>
      <Note feedback={feedback} />
    </form>
  );
}

export function WaiverButton({ workDate, active, requestedAt }: { workDate: string; active: boolean; requestedAt: string | null }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  return (
    <div className={styles.actions}>
      {active ? (
        <button className={styles.button} type="button" disabled={pending} onClick={() => send({ action: "withdraw", workDate })}>
          휴게 미이용 철회{requestedAt ? ` · ${requestedAt}` : ""}
        </button>
      ) : (
        <button className={styles.button} type="button" disabled={pending} onClick={() => send({ action: "waiver", workDate })}>휴게 미이용 요청</button>
      )}
      <p className={styles.muted}>본인이 직접 요청한 날만, 근로가 정확히 4시간일 때 0분으로 둡니다.</p>
      <Note feedback={feedback} />
    </div>
  );
}

export function RequestForm({ dayId, start, end }: { dayId: string; start: string; end: string }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    send({
      action: "request",
      dayId,
      start: String(form.get("start") ?? ""),
      end: String(form.get("end") ?? ""),
    }).catch(() => undefined);
  }
  return (
    <form className={styles.assignmentRow} onSubmit={onSubmit}>
      <label>출근<input name="start" type="time" defaultValue={start} required /></label>
      <label>퇴근<input name="end" type="time" defaultValue={end} /></label>
      <button className={styles.button} type="submit" disabled={pending}>출퇴근 정정 요청</button>
      <Note feedback={feedback} />
    </form>
  );
}

export function DecideButtons({ correctionId }: { correctionId: string }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  return (
    <div className={styles.actions}>
      <button className={`${styles.button} ${styles.primary}`} type="button" disabled={pending} onClick={() => send({ action: "decide", correctionId, accept: true })}>승인</button>
      <button className={styles.button} type="button" disabled={pending} onClick={() => send({ action: "decide", correctionId, accept: false })}>반려</button>
      <Note feedback={feedback} />
    </div>
  );
}

export function CorrectForm({ dayId, start, end, breakMinutes }: { dayId: string; start: string; end: string; breakMinutes: number }) {
  const { pending, feedback, send } = useSave("/api/erp/calendar");
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = String(form.get("breakMinutes") ?? "").trim();
    send({
      action: "correct",
      dayId,
      start: String(form.get("start") ?? ""),
      end: String(form.get("end") ?? ""),
      breakMinutes: raw === "" ? null : Number(raw),
    }).catch(() => undefined);
  }
  return (
    <form className={styles.assignmentRow} onSubmit={onSubmit}>
      <label>출근<input name="start" type="time" defaultValue={start} required /></label>
      <label>퇴근<input name="end" type="time" defaultValue={end} /></label>
      <label>휴게 분<input name="breakMinutes" inputMode="numeric" defaultValue={String(breakMinutes)} /></label>
      <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={pending}>시각 저장</button>
      <p className={styles.muted}>퇴근이 출근보다 이르거나 같으면 다음 날로 기록합니다. 휴게를 비우면 풀타임은 12:00–13:00 부여 휴게로 돌아갑니다.</p>
      <Note feedback={feedback} />
    </form>
  );
}
