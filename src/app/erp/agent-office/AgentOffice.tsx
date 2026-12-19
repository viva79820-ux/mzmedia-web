"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import type { overview, Ticket } from "@/lib/owner-office";
import { paint, xy } from "./room";
import s from "./office.module.css";

const api = "/api/erp/agent-office";
const names = [
  "운영실장",
  "행정실장",
  "제안서 담당",
  "CS 담당",
  "뉴스 연구원",
  "컨설턴트",
  "선임마케터",
  "선임개발자",
  "선임사무원",
  "선임연구원",
];
const labels = ["오피스", "컨설턴트", "결재"];
const icons = [
  "M3 21V4h12v17M15 10h6v11H2M7 8h4M7 12h4M8 21v5",
  "M4 4h16v13H10l-6 4V4zm4 5h8m-8 4h5",
  "M5 3h14v18H5zM8 12l3 3 5-6",
];
type Data = Awaited<ReturnType<typeof overview>>;
const stamp = (at: string) =>
  new Date(at).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function AgentOffice({
  paths,
  date,
}: {
  paths: string[];
  date: string;
}) {
  const [data, update] = useState<Data>(),
    [page, setPage] = useState(0),
    [person, choose] = useState(5),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [questions, write] = useState(["", ""]),
    [opinions, comment] = useState<Record<string, string>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const role = 0;
  const refresh = useCallback(async () => {
    try {
      const r = await fetch(api, { cache: "no-store" });
      if (!r.ok) throw Error();
      update(await r.json());
      return true;
    } catch {
      say("ERP를 불러오지 못했습니다. 로그인과 연결을 확인하세요.");
      return false;
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      clearInterval(first);
      clearInterval(t);
    };
  }, [refresh]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    paint(ctx, 0, person);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden && !page) paint(ctx, ++frame, person);
    }, 230);
    return () => clearInterval(t);
  }, [person, page]);
  function show(i: number) {
    setPage(i);
    say("");
    window.scrollTo(0, 0);
  }
  function talk(i: number) {
    if (i === 4 || (i >= 6 && i <= 8)) {
      location.assign(
        i === 4 ? "/erp/research" : "/erp/research?view=ideas&track=" + (i - 5),
      );
      return;
    }
    choose(i);
    show(1);
  }
  async function post(body: Record<string, unknown>) {
    if (busy) return false;
    say("");
    lock(true);
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        say(
          r.status === 409
            ? "처리 상태가 바뀌었거나 원본이 종료되었습니다. 기록을 확인하세요."
            : "처리하지 못했습니다. 로그인 상태를 확인하세요.",
        );
        await refresh();
        return false;
      }
      await refresh();
      return true;
    } catch {
      say("연결이 끊겼습니다. 기록을 새로 확인해 주세요.");
      return false;
    } finally {
      lock(false);
    }
  }
  const cases = data?.cases || [],
    pending = cases.filter(
      (a) => a.status === "결재 대기" || a.status === "보완 요청",
    );
  const count = pending.length + (data?.docs.length || 0);
  const notes = data?.notes || [];
  const work = [
    notes.find((n) => n.role === 0 && !n.question)?.title ||
      "업무 총괄 · 배정 및 검수",
    notes.find((n) => n.role === 1 && !n.question)?.body || "매출과 입금 점검",
    pending.length
      ? "검토할 문안 " + pending.length + "건"
      : "신규 회신안 준비",
    cases.length
      ? "최근 접수 · " + cases[0].title
      : "AI 질문 · 1:1 문의 · 견적 분류",
    "AI · 마케팅 · 개발 뉴스클리핑",
    "대표 · 경영과 의사결정",
    "콘텐츠 마케터 · 기획과 분석",
    "개발자 · 개발과 품질 관리",
    "사무직 · 문서와 행정 실무",
    notes.find((n) => n.title.includes("선임연구원"))?.body ||
      "뉴스·교육 자료 품질 검수",
  ];
  const live = data?.fresh;
  const state =
    data && !data.scheduler
      ? "예약 설정 확인 필요"
      : data?.paused
        ? "자동 처리 중지"
        : live
          ? "아침 보고 완료"
          : data?.at
            ? "서버 확인 필요"
            : "첫 실행 확인 중";
  async function decide(a: Ticket, result: string) {
    const text = opinions[a.id]?.trim() || "";
    if (result !== "승인" && !text) {
      say("의견 또는 수정 문안을 입력해 주세요.");
      return;
    }
    if (
      !window.confirm(
        a.title +
          " · " +
          a.version +
          "판을 " +
          result +
          "하시겠습니까? 외부 발송은 없습니다.",
      )
    )
      return;
    if (
      await post({
        action: "decide",
        id: a.id,
        result,
        text,
        version: a.version,
      })
    ) {
      comment({ ...opinions, [a.id]: "" });
      say(result + " 처리했습니다. 발송하지 않았습니다.");
    }
  }
  function ticket(a: Ticket) {
    const revise = a.status === "보완 요청";
    return (
      <article key={a.id}>
        <small>
          {a.source} · {stamp(a.at)} · {a.version}판
        </small>
        <h2>
          {a.title} · {a.status}
        </h2>
        <p>{a.summary}</p>
        <blockquote>{a.draft}</blockquote>
        <details>
          <summary>처리 이력</summary>
          {a.history.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
        </details>
        {(revise || a.status === "결재 대기") && (
          <>
            <textarea
              aria-label="결재 의견"
              placeholder={
                revise
                  ? "수정한 문안 전문"
                  : "결재 의견 · 보완 요청과 반려 시 필수"
              }
              value={opinions[a.id] || ""}
              onChange={(e) => comment({ ...opinions, [a.id]: e.target.value })}
              maxLength={4000}
            />
            <div className={s.row}>
              {(revise
                ? ["다시 상신", "반려"]
                : ["승인", "보완 요청", "반려"]
              ).map((result) => (
                <button
                  key={result}
                  disabled={busy}
                  onClick={() => decide(a, result)}
                >
                  {result}
                </button>
              ))}
            </div>
          </>
        )}
      </article>
    );
  }
  return (
    <main className={s.app}>
      <header>
        <b>✦ MZ MEDIA</b>
        <a
          href={
            paths.includes("/erp/work") ? "/erp/work" : "/erp/approvals/list"
          }
        >
          ERP 보기
        </a>
        <button
          onClick={async () => {
            await fetch("/api/os/auth/logout", { method: "POST" });
            location.replace("/os/login");
          }}
        >
          로그아웃
        </button>
      </header>
      <section>
        <h1>{page ? labels[page] : "대표 오피스"}</h1>
        {msg && (
          <div className={s.notice} role="status">
            {msg}
            <button
              onClick={() => {
                say("");
                void refresh();
              }}
            >
              새로고침
            </button>
          </div>
        )}
        {!data && !msg && <p>ERP 연결 중…</p>}
        <div hidden={page !== 0}>
          <button className={s.jump} onClick={() => show(2)}>
            <span>
              <small>
                {date} · {data ? "검토 " + count + "건" : "연결 중"}
              </small>
              {pending[0]?.title ||
                data?.docs[0]?.title ||
                (data ? "대기 중인 결재가 없습니다" : "결재함")}
            </span>
            <strong>{count ? "검토하기" : "기록 보기"}</strong>
          </button>
          <article className={s.room}>
            <div className={s.scene}>
              <canvas
                ref={canvas}
                width={400}
                height={354}
                aria-label="MZ MEDIA 픽셀 오피스"
              />
              {xy.map(([x, y], i) => (
                <button
                  key={i}
                  onClick={() => talk(i)}
                  style={{ left: x / 4 + "%", top: y / 3.54 + "%" }}
                >
                  {names[i]}
                </button>
              ))}
            </div>
            <div className={s.people}>
              <h2>조직과 담당 업무</h2>
              <div className={s.org}>
                <b>대표</b>
                <span>컨설턴트와 대화 · 최종 결재</span>
                <b>컨설턴트</b>
                <span>운영실장 · 행정실장 총괄</span>
                <b>운영실장</b>
                <span>CS 담당 · 제안서 담당 · 선임연구원</span>
                <b>선임연구원</b>
                <span>뉴스 연구원 · 선임마케터 · 선임개발자</span>
                <b>행정실장</b>
                <span>선임사무원 · 입금과 증빙 관리</span>
              </div>
              <Link className={s.study} href="/erp/research?view=ideas&track=0">
                컨설턴트의 대표 전용 수업
              </Link>
              {[5, 0, 1, 3, 2, 9, 4, 6, 7, 8]
                .map((i) => names[i])
                .map((name) => {
                  const i = names.indexOf(name);
                  return (
                    <button key={name} onClick={() => talk(i)}>
                      <i
                        style={{
                          backgroundColor: [
                            "#4896ff",
                            "#20ba92",
                            "#ed853d",
                            "#a778f3",
                            "#fc7298",
                            "#f5c34b",
                            "#e9adbf",
                            "#93cfff",
                            "#85d0b4",
                            "#69d8dc",
                          ][i],
                        }}
                      >
                        {
                          [
                            "운",
                            "행",
                            "제",
                            "CS",
                            "뉴",
                            "컨",
                            "마",
                            "개",
                            "사",
                            "연",
                          ][i]
                        }
                      </i>
                      <span>
                        {name}
                        <small>{work[i]}</small>
                      </span>
                      <em>
                        {i === 5
                          ? "대화"
                          : i === 4
                            ? "기사 보기"
                            : i >= 6 && i <= 8
                              ? "수업 보기"
                              : "컨설턴트 경유"}
                      </em>
                    </button>
                  );
                })}
            </div>
          </article>
          <article>
            <h2>{state}</h2>
            <small>
              {data?.at
                ? "최근 자동 점검 " + stamp(data.at)
                : "매일 오전 7시 · 한국 시간"}{" "}
              · {data?.ai ? "AI 대화 설정됨" : "ERP 집계 모드"}
            </small>
            {data && (
              <details>
                <summary>자동 업무 설정</summary>
                {data.canUndo && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("최근 CS 표현 자동 개선을 되돌릴까요?"))
                        void post({ action: "rollback" });
                    }}
                  >
                    CS 자동 개선 되돌리기
                  </button>
                )}
                <p>
                  07시 문의 점검·뉴스클리핑·업무 보고 · 평일 09시 영업 점검 ·
                  표준 회신안 준비
                </p>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        data.paused
                          ? "자동 업무를 재개할까요?"
                          : "다음 점검부터 자동 업무를 중지할까요?",
                      )
                    )
                      void post({ action: "pause", pause: !data.paused });
                  }}
                >
                  {data.paused ? "재개" : "자동 처리 중지"}
                </button>
              </details>
            )}
          </article>
        </div>
        {page === 1 && (
          <>
            <div className={s.row}>
              <b>대표 전용 · 컨설턴트</b>
              <Link href="/erp/research?view=ideas&track=0">대표 수업</Link>
            </div>
            {person !== 5 && (
              <div className={s.row}>
                <span>{names[person]} 관련 상담</span>
                <button onClick={() => choose(5)}>주제 해제</button>
              </div>
            )}
            <article>
              <textarea
                maxLength={4000}
                rows={3}
                placeholder={names[5] + "에게 질문하거나 초안을 요청하세요"}
                aria-label="대화 입력"
                value={questions[role]}
                disabled={busy}
                onChange={(e) =>
                  write(
                    questions.map((q, i) => (role === i ? e.target.value : q)),
                  )
                }
              />
              <button
                className={s.send}
                disabled={busy || !questions[role].trim()}
                onClick={async () => {
                  if (
                    await post({
                      action: "ask",
                      role,
                      text:
                        (person !== 5 ? "[" + names[person] + "] " : "") +
                        questions[role],
                    })
                  )
                    write((old) => old.map((q, i) => (role === i ? "" : q)));
                }}
              >
                {busy ? "처리 중…" : "보내기"}
              </button>
              <small>
                대화와 초안은 ERP에 기록됩니다. 외부 발송은 하지 않습니다.
              </small>
            </article>
            {notes
              .filter(
                (n) =>
                  !n.by ||
                  n.role === 2 ||
                  n.question ||
                  n.title === "대표 설정",
              )
              .map((n, i) => (
                <article key={i}>
                  {n.question && <blockquote>{n.question}</blockquote>}
                  <small>{stamp(n.at)}</small>
                  <h2>{n.title}</h2>
                  <p>{n.body}</p>
                </article>
              ))}
          </>
        )}
        {page === 2 && (
          <>
            <article>
              <Link href="/erp/approvals/list">ERP 결재 문서 전체 보기</Link>
              {data?.docs.map((d) => (
                <p key={d.id}>
                  <a href={"/erp/approvals/list/" + d.id}>{d.title}</a>
                </p>
              ))}
            </article>
            <small>회신 문안만 승인합니다. 고객 발송은 별도입니다.</small>
            {pending.map(ticket)}
            {data && !count && <p>검토할 결재가 없습니다.</p>}
            <details>
              <summary>회신 처리 기록</summary>
              {cases.filter((a) => !pending.includes(a)).map(ticket)}
            </details>
          </>
        )}
      </section>
      <nav>
        {labels.map((label, i) => (
          <button
            key={label}
            onClick={() => show(i)}
            aria-current={page === i ? "page" : undefined}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinejoin="round"
            >
              <path d={icons[i]} />
            </svg>
            {label}
            {i === 2 && count > 0 && <b>{count}</b>}
          </button>
        ))}
      </nav>
    </main>
  );
}
