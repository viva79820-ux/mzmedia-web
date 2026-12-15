"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "../erp.module.css";

type Reply = {
  answer: string;
  href?: string;
  linkLabel?: string;
  links?: { href: string; label: string }[];
  examples?: string[];
};

export function AssistantPanel({ examples }: { examples: { label: string; query: string }[] }) {
  const [draft, setDraft] = useState("");
  const [turn, setTurn] = useState<{ question: string; reply: Reply } | null>(null);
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
    const data = (await response.json().catch(() => null)) as ({ ok?: boolean; message?: string } & Reply) | null;
    setBusy(false);
    if (!response.ok || !data?.ok || typeof data.answer !== "string") {
      setNotice(data?.message || "질문하지 못했습니다.");
      return;
    }
    setDraft(text);
    setTurn({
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

  return (
    <article className={`${styles.card} ${styles.ask}`}>
      <div className={styles.askExamples}>
        {examples.map((example) => (
          <button key={example.query} className={styles.button} type="button" disabled={busy} onClick={() => ask(example.query).catch(() => setNotice("질문하지 못했습니다."))}>
            {example.label}
          </button>
        ))}
      </div>
      {turn ? (
        <div className={styles.askLog}>
          <p className={styles.askMine}>{turn.question}</p>
          <div className={styles.askReply}>
            <p>{turn.reply.answer}</p>
            {turn.reply.href && turn.reply.linkLabel ? (
              <p><Link href={turn.reply.href}>{turn.reply.linkLabel}</Link></p>
            ) : null}
            {turn.reply.links && turn.reply.links.length > 0 ? (
              <p>
                {turn.reply.links.map((link) => (
                  <Link key={link.href} href={link.href}>{link.label}</Link>
                ))}
              </p>
            ) : null}
            {turn.reply.examples && turn.reply.examples.length > 0 ? (
              <ul>
                {turn.reply.examples.map((example) => <li key={example}>{example}</li>)}
              </ul>
            ) : null}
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
          <input name="question" value={draft} maxLength={200} placeholder="질문" onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={busy}>보내기</button>
      </form>
      {notice ? <p className={styles.formError}>{notice}</p> : null}
    </article>
  );
}
