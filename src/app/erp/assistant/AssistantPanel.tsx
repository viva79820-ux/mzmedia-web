"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import styles from "../erp.module.css";

type Reply = {
  answer: string;
  href?: string;
  linkLabel?: string;
  links?: { href: string; label: string }[];
  examples?: string[];
  withheld?: boolean;
};

type HistoryItem = {
  id: string;
  title: string;
  kind: string;
  askedOn: string;
  askedClock: string;
};

type View =
  | { mode: "ask"; question: string; reply: Reply }
  | { mode: "history"; item: HistoryItem; reply: Reply; replayed: boolean };

export function AssistantPanel({
  examples,
  history,
}: {
  examples: { label: string; query: string }[];
  history: HistoryItem[];
}) {
  const questionRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [items, setItems] = useState(history);
  const [view, setView] = useState<View | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch("/api/erp/assistant", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: text }),
    });
    const data = (await response.json().catch(() => null)) as ({ ok?: boolean; message?: string; history?: HistoryItem | null } & Reply) | null;
    setBusy(false);
    if (!response.ok || !data?.ok || typeof data.answer !== "string") {
      setNotice(data?.message || "질문하지 못했습니다.");
      return;
    }
    setDraft(text);
    if (data.history?.id && data.history.title) {
      setItems((current) => [data.history as HistoryItem, ...current.filter((item) => item.id !== data.history?.id)].slice(0, 30));
    }
    setView({
      mode: "ask",
      question: text,
      reply: {
        answer: data.answer,
        href: data.href,
        linkLabel: data.linkLabel,
        links: data.links,
        examples: data.examples,
      },
    });
  }

  async function openHistory(id: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch(`/api/erp/assistant/history/${id}`);
    const data = (await response.json().catch(() => null)) as ({
      ok?: boolean;
      message?: string;
      item?: HistoryItem;
      replayed?: boolean;
    } & Reply) | null;
    setBusy(false);
    if (!response.ok || !data?.ok || !data.item || typeof data.answer !== "string") {
      setNotice(data?.message || "검색 이력을 열지 못했습니다.");
      return;
    }
    const replayed = data.replayed === true && data.withheld !== true;
    setView({
      mode: "history",
      item: data.item,
      replayed,
      reply: {
        answer: data.answer,
        href: replayed ? data.href : undefined,
        linkLabel: replayed ? data.linkLabel : undefined,
        links: replayed ? data.links : undefined,
      },
    });
  }

  async function removeHistory(id: string) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    const response = await fetch(`/api/erp/assistant/history/${id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
    setBusy(false);
    if (!response.ok || !data?.ok) {
      setNotice(data?.message || "검색 이력을 지우지 못했습니다.");
      return;
    }
    setItems((current) => current.filter((item) => item.id !== id));
    setView((current) => (current?.mode === "history" && current.item.id === id ? null : current));
  }

  return (
    <article className={`${styles.card} ${styles.ask}`}>
      <div className={styles.askBoard}>
        <div className={styles.askThreads}>
          <h2>최근 이력</h2>
          {items.length === 0 ? <p className={styles.askEmpty}>아직 검색 이력이 없습니다.</p> : null}
          {items.map((item) => (
            <div key={item.id} className={styles.askRow}>
              <button
                className={styles.askOpen}
                type="button"
                aria-pressed={view?.mode === "history" && view.item.id === item.id}
                disabled={busy}
                onClick={() => openHistory(item.id).catch(() => setNotice("검색 이력을 열지 못했습니다."))}
              >
                <span>{item.title}</span>
                <small>{item.askedOn} {item.askedClock.slice(0, 5)}</small>
              </button>
              <details className={styles.askMore}>
                <summary aria-label="메뉴">⋯</summary>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => removeHistory(item.id).catch(() => setNotice("검색 이력을 지우지 못했습니다."))}
                >
                  삭제
                </button>
              </details>
            </div>
          ))}
        </div>
        <div className={styles.askMain}>
          <div className={styles.askExamples}>
            {examples.map((example) => (
              <button
                key={example.query}
                className={styles.button}
                type="button"
                disabled={busy}
                onClick={() => {
                  setDraft(example.query);
                  questionRef.current?.focus();
                }}
              >
                {example.label}
              </button>
            ))}
          </div>
          {view?.mode === "ask" ? (
            <div className={styles.askLog}>
              <p className={styles.askMine}>{view.question}</p>
              <ReplyBody reply={view.reply} />
            </div>
          ) : null}
          {view?.mode === "history" ? (
            <div className={styles.askLog}>
              <p className={styles.askMine}>{view.item.title}</p>
              <div className={styles.askReply}>
                {view.replayed ? <p>{view.item.askedOn} 질문을 다시 조회한 답입니다.</p> : null}
                <p>{view.reply.answer}</p>
                <ReplyLinks reply={view.reply} />
              </div>
            </div>
          ) : null}
          <form
            className={styles.assignmentRow}
            onSubmit={(event) => {
              event.preventDefault();
              ask(draft).catch(() => setNotice("질문하지 못했습니다."));
            }}
          >
            <label className={styles.field}>
              <span>질문</span>
              <input ref={questionRef} name="question" value={draft} maxLength={200} placeholder="질문" onChange={(event) => setDraft(event.target.value)} />
            </label>
            <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy}>보내기</button>
          </form>
          {notice ? <p className={styles.formError}>{notice}</p> : null}
        </div>
      </div>
    </article>
  );
}

function ReplyLinks({ reply }: { reply: Reply }) {
  return (
    <>
      {reply.href && reply.linkLabel ? (
        <p><Link href={reply.href}>{reply.linkLabel}</Link></p>
      ) : null}
      {reply.links && reply.links.length > 0 ? (
        <p>
          {reply.links.map((link) => (
            <Link key={link.href} href={link.href}>{link.label}</Link>
          ))}
        </p>
      ) : null}
    </>
  );
}

function ReplyBody({ reply }: { reply: Reply }) {
  return (
    <div className={styles.askReply}>
      <p>{reply.answer}</p>
      <ReplyLinks reply={reply} />
      {reply.examples && reply.examples.length > 0 ? (
        <ul>
          {reply.examples.map((example) => <li key={example}>{example}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
