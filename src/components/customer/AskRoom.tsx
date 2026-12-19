"use client";
import { CsFeedback } from "@/components/home/CsFeedback";

import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";

type LinkItem = { href: string; label: string };

type Answer = {
  markdown: string;
  links: LinkItem[];
  needsInquiry: boolean;
  context?: string;
  feedbackId?: string;
};

type Turn = {
  id: string;
  question: string;
  answer?: Answer;
  failed?: boolean;
};

const samples = [
  "홈페이지를 새로 만들 수 있나요?",
  "블로그와 SNS 운영도 맡길 수 있나요?",
  "행사 촬영과 편집이 가능한가요?",
  "상세페이지 디자인을 맡기고 싶어요.",
  "라이브 방송 장비를 빌릴 수 있나요?",
  "지금까지 만든 작업 사례를 보고 싶어요.",
];

const storageKey = "mz-ask-turns";

function safeHref(href: string) {
  if (href.startsWith("/") && !href.startsWith("//") && !href.includes("\\"))
    return href;
  if (/^https?:\/\//.test(href)) return href;
  return "";
}

function readTurns(): Turn[] {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Partial<Turn>;
        if (typeof row.id !== "string" || typeof row.question !== "string")
          return [];
        const question = row.question.slice(0, 800);
        if (question.length < 2) return [];
        const answerSource = row.answer;
        const answer =
          answerSource && typeof answerSource.markdown === "string"
            ? {
                markdown: answerSource.markdown.slice(0, 4000),
                links: Array.isArray(answerSource.links)
                  ? answerSource.links
                      .flatMap((link) => {
                        if (
                          !link ||
                          typeof link.href !== "string" ||
                          typeof link.label !== "string"
                        )
                          return [];
                        const href = safeHref(link.href);
                        return href
                          ? [{ href, label: link.label.slice(0, 80) }]
                          : [];
                      })
                      .slice(0, 6)
                  : [],
                needsInquiry: answerSource.needsInquiry === true,
                context:
                  typeof answerSource.context === "string"
                    ? answerSource.context
                    : "",
              }
            : undefined;
        return [
          {
            id: row.id.slice(0, 40),
            question,
            answer,
            failed: row.failed === true && !answer,
          },
        ];
      })
      .slice(-20);
  } catch {
    return [];
  }
}

export function AskRoom() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setTurns(readTurns());
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(storageKey, JSON.stringify(turns));
  }, [ready, turns]);

  async function ask(text: string, retryId?: string) {
    const question = text.trim();
    if (question.length < 2 || busy) return;
    seq.current += 1;
    const id = retryId ?? `q-${seq.current}`;
    const history = turns
      .filter((turn) => turn.answer?.markdown)
      .slice(-6)
      .map((turn) => ({
        question: turn.question,
        answer: turn.answer?.markdown ?? "",
      }));
    setBusy(true);
    setError("");
    setMessage("");
    setTurns((current) =>
      retryId
        ? current.map((turn) =>
            turn.id === retryId
              ? { id: turn.id, question: turn.question }
              : turn,
          )
        : [...current, { id, question }],
    );
    try {
      const response = await fetch("/api/home/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: question, history }),
      });
      const body = (await response.json().catch(() => null)) as
        (Answer & { error?: string }) | null;
      if (!response.ok || !body || typeof body.markdown !== "string") {
        setTurns((current) =>
          current.map((turn) =>
            turn.id === id ? { ...turn, failed: true } : turn,
          ),
        );
        setError(body?.error || "답변을 불러오지 못했습니다.");
        return;
      }
      const answer: Answer = {
        markdown: body.markdown,
        links: Array.isArray(body.links) ? body.links : [],
        needsInquiry: body.needsInquiry === true,
        context: body.context,
        feedbackId: body.feedbackId,
      };
      setTurns((current) =>
        current.map((turn) =>
          turn.id === id ? { ...turn, answer, failed: false } : turn,
        ),
      );
    } catch {
      setTurns((current) =>
        current.map((turn) =>
          turn.id === id ? { ...turn, failed: true } : turn,
        ),
      );
      setError("답변을 불러오지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  function clearChat() {
    setTurns([]);
    setError("");
    setMessage("");
    sessionStorage.removeItem(storageKey);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    ask(message).catch(() => setError("답변을 불러오지 못했습니다."));
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    event.preventDefault();
    ask(message).catch(() => setError("답변을 불러오지 못했습니다."));
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(262px,0.43fr)]">
      <section
        className="grid gap-5 rounded-[11px] border border-line bg-white p-6"
        aria-labelledby="ask-room-title"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="ask-room-title"
              className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]"
            >
              어떤 도움이 필요하신가요?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              질문을 직접 입력하거나 옆의 예시를 선택하세요.
            </p>
          </div>
          {turns.length > 0 ? (
            <button
              type="button"
              onClick={clearChat}
              className="shrink-0 text-sm font-semibold text-accent"
            >
              새 대화
            </button>
          ) : null}
        </div>
        <div
          className="grid gap-3"
          role="log"
          aria-label="질문과 답변"
          aria-live="polite"
        >
          {turns.map((turn) => {
            const pending =
              busy && !turn.answer && turn.id === turns[turns.length - 1]?.id;
            return (
              <div key={turn.id} className="grid gap-3">
                <div className="rounded-[11px] bg-paper px-4 py-3 text-sm leading-6 text-ink">
                  <p>{turn.question}</p>
                </div>
                {turn.answer ? (
                  <article className="rounded-[11px] border border-line px-4 py-3 text-sm leading-6 text-ink">
                    <p className="mb-1 text-xs font-semibold text-muted">
                      엠지미디어 AI
                    </p>
                    <p className="whitespace-pre-wrap">
                      {turn.answer.markdown}
                    </p>
                    <CsFeedback id={turn.answer.feedbackId} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      {turn.answer.links.map((link) => {
                        const href = safeHref(link.href);
                        if (!href) return null;
                        return /^https?:\/\//.test(href) ? (
                          <a
                            key={href}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-md border border-[#d4dfe8] px-3 py-1.5 text-xs font-semibold text-accent"
                          >
                            {link.label}
                          </a>
                        ) : (
                          <Link
                            key={href}
                            href={href}
                            className="rounded-md border border-[#d4dfe8] px-3 py-1.5 text-xs font-semibold text-accent"
                          >
                            {link.label}
                          </Link>
                        );
                      })}
                      <Link
                        href={`/inquiries?question=${encodeURIComponent([turn.answer.context, turn.question].filter(Boolean).join(" · ").slice(0, 1200))}`}
                        className="rounded-md border border-[#d4dfe8] px-3 py-1.5 text-xs font-semibold text-accent"
                      >
                        1:1 문의
                      </Link>
                    </div>
                  </article>
                ) : null}
                {pending ? (
                  <article
                    className="rounded-[11px] border border-line px-4 py-3 text-sm leading-6"
                    role="status"
                  >
                    <p className="mb-1 text-xs font-semibold text-muted">
                      엠지미디어 AI
                    </p>
                    <p>관련 서비스 정보를 확인하고 있습니다.</p>
                  </article>
                ) : null}
                {!turn.answer && !pending ? (
                  <article className="rounded-[11px] border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">
                    <p className="mb-1 text-xs font-semibold">
                      답변을 불러오지 못했습니다.
                    </p>
                    <p>잠시 후 다시 시도해 주세요.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md border border-[#d4dfe8] bg-white px-3 py-1.5 text-xs font-semibold text-accent"
                        onClick={() =>
                          ask(turn.question, turn.id).catch(() =>
                            setError("답변을 불러오지 못했습니다."),
                          )
                        }
                      >
                        다시 시도
                      </button>
                      <Link
                        href="/estimate"
                        className="rounded-md border border-[#d4dfe8] bg-white px-3 py-1.5 text-xs font-semibold text-accent"
                      >
                        견적 문의
                      </Link>
                    </div>
                  </article>
                ) : null}
              </div>
            );
          })}
        </div>
        <form onSubmit={onSubmit} className="grid gap-3">
          <label
            htmlFor="ask-question"
            className="text-sm font-semibold text-ink"
          >
            질문
          </label>
          <textarea
            id="ask-question"
            name="question"
            required
            maxLength={800}
            rows={4}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="예: 우리 회사 홈페이지를 새로 만들고 싶어요."
            className="w-full resize-y rounded-md border border-line bg-white px-3 py-3 text-sm leading-6 text-ink outline-none focus:outline focus:outline-2 focus:outline-accent"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              서비스 안내와 작업 사례를 바탕으로 답합니다.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "확인 중" : "질문 보내기"}
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          ) : null}
        </form>
      </section>
      <aside className="rounded-[11px] border border-line bg-paper p-6">
        <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">
          질문 예시
        </h2>
        <ul className="mt-4 grid gap-2">
          {samples.map((sample) => (
            <li key={sample}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md border border-line bg-white px-3 py-3 text-left text-sm leading-6 text-ink hover:border-accent"
                onClick={() =>
                  ask(sample).catch(() =>
                    setError("답변을 불러오지 못했습니다."),
                  )
                }
              >
                {sample}
                <span aria-hidden="true">↗</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
