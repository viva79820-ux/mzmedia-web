"use client";

import { useEffect, useRef, useState } from "react";

type Message = {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
  mine: boolean;
};

function seoulDay(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(iso));
}

function merge(current: Message[], incoming: Message[]) {
  const map = new Map<string, Message>();
  for (const message of [...current, ...incoming]) map.set(message.id, message);
  return [...map.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function TeamRoom() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [perm, setPerm] = useState<NotificationPermission | "unsupported" | "unknown">("unknown");
  const boxRef = useRef<HTMLDivElement>(null);
  const lastIdRef = useRef("");
  const stickRef = useRef(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !stickRef.current) return;
    box.scrollTop = box.scrollHeight;
  }, [messages]);

  useEffect(() => {
    let alive = true;

    async function markRead() {
      await fetch("/api/os/team-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ read: true }),
      });
      window.dispatchEvent(new Event("team-chat-read"));
    }

    async function loadNew() {
      if (document.visibilityState !== "visible") return;
      const after = lastIdRef.current;
      const response = await fetch(after ? `/api/os/team-chat?after=${encodeURIComponent(after)}` : "/api/os/team-chat");
      if (!response.ok || !alive) return;
      const data = (await response.json()) as { messages: Message[]; hasMore?: boolean };
      setMessages((current) => {
        const next = after ? merge(current, data.messages) : data.messages;
        lastIdRef.current = next.at(-1)?.id ?? "";
        return next;
      });
      if (!after) setHasMore(Boolean(data.hasMore));
      if (document.visibilityState === "visible") await markRead();
    }

    loadNew().catch(() => undefined);
    const timer = window.setInterval(() => {
      loadNew().catch(() => undefined);
    }, 3000);
    function onShow() {
      if (document.visibilityState === "visible") loadNew().catch(() => undefined);
    }
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    const box = boxRef.current;
    const previousHeight = box?.scrollHeight ?? 0;
    stickRef.current = false;
    const response = await fetch(`/api/os/team-chat?before=${encodeURIComponent(first.id)}`);
    if (!response.ok) return;
    const data = (await response.json()) as { messages: Message[]; hasMore: boolean };
    setHasMore(data.hasMore);
    setMessages((current) => merge(data.messages, current));
    requestAnimationFrame(() => {
      if (box) box.scrollTop += box.scrollHeight - previousHeight;
    });
  }

  async function send() {
    const body = text.trim();
    if (!body) return;
    const response = await fetch("/api/os/team-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    const data = (await response.json()) as { error?: string; message?: Message };
    if (!response.ok || !data.message) {
      setError(data.error || "보내지 못했습니다.");
      return;
    }
    setError("");
    setText("");
    stickRef.current = true;
    setMessages((current) => {
      const next = merge(current, [data.message as Message]);
      lastIdRef.current = next.at(-1)?.id ?? "";
      return next;
    });
    await fetch("/api/os/team-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read: true }),
    });
    window.dispatchEvent(new Event("team-chat-read"));
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send().catch(() => setError("보내지 못했습니다."));
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">글만 보내며, 링크는 주소 그대로 보입니다.</p>
        {perm === "unsupported" ? null : (
          <button
            type="button"
            disabled={perm === "granted"}
            onClick={() => {
              Notification.requestPermission().then(setPerm).catch(() => undefined);
            }}
            className="shrink-0 rounded-lg border border-line px-3 py-1 text-sm disabled:text-muted"
          >
            {perm === "granted" ? "알림 켜짐" : "알림 켜기"}
          </button>
        )}
      </div>
      <div
        ref={boxRef}
        className="max-h-[28rem] space-y-3 overflow-y-auto"
        onScroll={(event) => {
          const box = event.currentTarget;
          stickRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
      >
        {hasMore ? (
          <button type="button" onClick={() => loadOlder().catch(() => undefined)} className="text-sm font-semibold text-accent">
            이전 메시지 더 보기
          </button>
        ) : null}
        {messages.length === 0 ? <p className="text-sm text-muted">아직 메시지가 없습니다.</p> : null}
        {messages.map((message, index) => {
          const day = seoulDay(message.createdAt);
          const previous = index > 0 ? seoulDay(messages[index - 1].createdAt) : "";
          return (
            <div key={message.id}>
              {day !== previous ? (
                <div className="flex items-center gap-3 py-1 text-xs text-muted">
                  <span className="h-px flex-1 bg-line" />
                  <span>{day}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              ) : null}
              <article className={message.mine ? "text-right" : ""}>
                <p className="text-xs text-muted">
                  {message.authorName} · {new Date(message.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                </p>
                <div className={`mt-1 inline-block max-w-[85%] rounded-xl px-3 py-2 text-left ${message.mine ? "bg-accent/10" : "bg-paper"}`}>
                  <p className="whitespace-pre-wrap text-sm">{message.body}</p>
                </div>
              </article>
            </div>
          );
        })}
      </div>
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send().catch(() => setError("보내지 못했습니다."));
        }}
        className="space-y-2"
      >
        <textarea
          required
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="메시지"
          className="min-h-20 w-full rounded-lg border border-line px-3 py-2 text-sm"
        />
        <button className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white">보내기</button>
      </form>
    </section>
  );
}
