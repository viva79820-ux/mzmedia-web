"use client";
import { useState } from "react";
export function CsFeedback({ id }: { id?: string }) {
  const [status, mark] = useState("");
  if (!id) return null;
  async function send(helpful: boolean) {
    mark("기록 중…");
    try {
      const r = await fetch("/api/home/ask/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, helpful }),
      });
      mark(
        r.ok
          ? helpful
            ? "도움이 됐다니 다행입니다."
            : "원하신 내용과 다른 점을 알려주시면 바로잡겠습니다."
          : "저장하지 못했습니다. 대화는 계속할 수 있습니다.",
      );
    } catch {
      mark("의견을 저장하지 못했습니다.");
    }
  }
  return (
    <div className="mt-3 flex gap-3 text-xs text-slate-600" aria-live="polite">
      {status || (
        <>
          <button
            type="button"
            className="rounded-lg border p-2"
            onClick={() => send(true)}
          >
            해결됐어요
          </button>
          <button
            type="button"
            className="rounded-lg border p-2"
            onClick={() => send(false)}
          >
            답이 달라요
          </button>
        </>
      )}
    </div>
  );
}
