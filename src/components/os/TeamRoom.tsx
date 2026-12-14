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

function seoulMinute(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function MessageBody({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <p className="whitespace-pre-wrap text-sm leading-5">
      {parts.map((part, index) =>
        /^https?:\/\//.test(part) ? (
          <a key={`${index}-${part}`} href={part} target="_blank" rel="noopener noreferrer" className="text-accent underline">
            {part}
          </a>
        ) : (
          <span key={`${index}-${part}`}>{part}</span>
        ),
      )}
    </p>
  );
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastIdRef = useRef("");
  const stickRef = useRef(true);
  const pillTimer = useRef<number | null>(null);
  const [datePill, setDatePill] = useState("");
  const [pillOn, setPillOn] = useState(false);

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
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    const max = 5 * 20 + 16;
    input.style.height = `${Math.min(input.scrollHeight, max)}px`;
  }, [text]);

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

  useEffect(() => {
    return () => {
      if (pillTimer.current) window.clearTimeout(pillTimer.current);
    };
  }, []);

  function onListScroll(event: React.UIEvent<HTMLDivElement>) {
    const box = event.currentTarget;
    stickRef.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const top = box.getBoundingClientRect().top;
    let day = "";
    for (const node of box.querySelectorAll<HTMLElement>("[data-day]")) {
      if (node.getBoundingClientRect().bottom > top + 8) {
        day = node.dataset.day ?? "";
        break;
      }
    }
    if (day) setDatePill(day);
    setPillOn(true);
    if (pillTimer.current) window.clearTimeout(pillTimer.current);
    pillTimer.current = window.setTimeout(() => setPillOn(false), 500);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send().catch(() => setError("보내지 못했습니다."));
    }
  }

  return (
    <section className="flex h-[calc(100dvh-19rem)] min-h-72 flex-col rounded-2xl border border-line bg-white p-4 lg:h-[calc(100dvh-16.5rem)]">
      {perm === "unsupported" ? null : (
        <div className="mb-2 flex shrink-0 justify-end">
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
        </div>
      )}
      <div className="relative min-h-0 flex-1">
      <div
        ref={boxRef}
        className="h-full space-y-2 overflow-y-auto"
        onScroll={onListScroll}
      >
        {hasMore ? (
          <button type="button" onClick={() => loadOlder().catch(() => undefined)} className="text-sm font-semibold text-accent">
            이전 메시지 더 보기
          </button>
        ) : null}
        {messages.length === 0 ? <p className="text-sm text-muted">아직 메시지가 없습니다.</p> : null}
        {messages.map((message, index) => {
          const day = seoulDay(message.createdAt);
          const minute = seoulMinute(message.createdAt);
          const previous = messages[index - 1];
          const previousDay = previous ? seoulDay(previous.createdAt) : "";
          const grouped =
            previous &&
            previousDay === day &&
            previous.mine === message.mine &&
            (message.mine || previous.authorName === message.authorName) &&
            seoulMinute(previous.createdAt) === minute;
          return (
            <div key={message.id}>
              {day !== previousDay ? (
                <div className="flex items-center gap-3 py-1 text-xs text-muted">
                  <span className="h-px flex-1 bg-line" />
                  <span>{day}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              ) : null}
              <article data-day={day} className={`flex ${message.mine ? "justify-end" : "justify-start"}`}>
                <div className="max-w-[85%]">
                  {grouped ? null : (
                    <p className={`mb-1 text-xs text-muted ${message.mine ? "text-right" : ""}`}>
                      {message.mine ? minute : `${message.authorName} · ${minute}`}
                    </p>
                  )}
                  <div
                    className={`inline-block rounded-xl px-3 py-2 text-left ${message.mine ? "bg-[#e3e9f5]" : "border border-line bg-white"}`}
                  >
                    <MessageBody text={message.body} />
                  </div>
                </div>
              </article>
            </div>
          );
        })}
      </div>
        <p
          data-date-pill=""
          className={`pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-ink/80 px-3 py-1 text-xs text-white transition-opacity duration-300 ${pillOn && datePill ? "opacity-100" : "opacity-0"}`}
        >
          {datePill}
        </p>
      </div>
      {error ? <p className="mt-2 shrink-0 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send().catch(() => setError("보내지 못했습니다."));
        }}
        className="mt-3 shrink-0"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            required
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="메시지"
            className="max-h-[7.25rem] min-h-9 w-full resize-none overflow-y-auto rounded-lg border border-line px-3 py-2 text-sm leading-5"
          />
          <button className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white">보내기</button>
        </div>
        <p className="mt-1 text-xs text-muted">Enter 보내기 · Shift+Enter 줄바꿈</p>
      </form>
    </section>
  );
}
