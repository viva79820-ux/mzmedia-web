"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { OperationsAssistant } from "@/components/os/OperationsAssistant";
import { paint, xy } from "./room";
import styles from "./office.module.css";

const seats = [
  {
    name: "운영실장",
    job: "업무 총괄 · 배정 및 검토",
    links: [
      ["업무일정표", "/erp/work"],
      ["수신함", "/os/inbox"],
      ["프로젝트", "/os/projects"],
    ],
  },
  {
    name: "행정실장",
    job: "행정 · 매출 및 입금",
    links: [
      ["결재 문서", "/erp/approvals/list"],
      ["매출·입금", "/os/finance/payments"],
      ["지출·원가", "/os/finance/costs"],
    ],
  },
  {
    name: "제안서 발송",
    job: "운영실장 직속 · 제안 준비",
    links: [
      ["영업 관리", "/os/leads"],
      ["견적 수신함", "/erp/estimates"],
      ["문서 초안", "/os/drafts"],
    ],
  },
];
const shortcuts = [
  ["업무일정표", "/erp/work"],
  ["결재 문서", "/erp/approvals/list"],
  ["매출·입금", "/os/finance/payments"],
  ["업무일지", "/erp/journal"],
];

export function AgentOffice({
  paths,
  date,
}: {
  paths: string[];
  date: string;
}) {
  const [selected, select] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    paint(ctx, frame, selected);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) paint(ctx, ++frame, selected);
    }, 180);
    return () => window.clearInterval(timer);
  }, [selected]);

  function links(items: string[][]) {
    return items
      .filter(([, href]) => paths.includes(href))
      .map(([name, href]) => (
        <Link key={href} prefetch={false} href={href}>
          {name}
        </Link>
      ));
  }

  return (
    <div className={styles.office}>
      <div className={styles.top}>
        <div>
          <strong>MZ MEDIA</strong>
          <h1>에이전트 오피스</h1>
        </div>
        <span>{date}　·　대표 전용</span>
      </div>
      <nav className={styles.links} aria-label="업무 바로가기">
        {links(shortcuts)}
      </nav>
      <div className={styles.grid}>
        <div className={styles.panel}>
          <div className={styles.scene}>
            <canvas
              width={400}
              height={177}
              ref={canvas}
              aria-label="MZ MEDIA 픽셀 사무실"
            />
            {xy.map(([x, y], i) => (
              <button
                type="button"
                key={i}
                aria-label={seats[i].name}
                aria-pressed={i === selected}
                onClick={() => select(i)}
                style={{ left: x / 4 + "%", top: (y - 2) / 1.77 + "%" }}
              >
                <span>{seats[i].name}</span>
              </button>
            ))}
          </div>
          <div className={styles.pad}>
            <h2>{seats[selected].name} 업무</h2>
            <nav className={styles.links} aria-label="담당 업무">
              {links(seats[selected].links)}
            </nav>
            {selected === 2 && (
              <p>
                제안 준비는 회사 PC 오피스에서 운영실장에게 요청하세요. 외부 발송은 자동으로 진행되지 않습니다.
              </p>
            )}
            {paths.includes("/os") && (
              <div className={styles.command}>
                <h2>대표 지시 · ERP</h2>
                <p>
                  납기를 조회하거나 프로젝트 담당자에게 할 일을 등록할 수
                  있습니다.
                </p>
                <OperationsAssistant embedded />
              </div>
            )}
          </div>
        </div>
        <aside>
          <div className={styles.panel}>
            <div className={styles.pad}>
              <h2>조직도</h2>
              <p>대표　·　두 실장에게 직접 지시</p>
              {seats.map((seat, i) => (
                <button
                  type="button"
                  key={seat.name}
                  className={styles.person}
                  aria-pressed={selected === i}
                  onClick={() => select(i)}
                >
                  <span>{i === 0 ? "01" : i === 1 ? "02" : "03"}</span>
                  <div>
                    <b>{seat.name}</b>
                    <small>{seat.job}</small>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className={styles.panel}>
            <div className={styles.pad}>
              <h2>회사 PC 오피스</h2>
              <p>
                실장에게 AI 업무를 맡기거나 기존 보고서를 확인하려면 오피스가
                실행 중인 회사 PC에서 열어 주세요.
              </p>
              <a
                className={styles.local}
                href="http://127.0.0.1:18763/"
                target="_blank"
                rel="noopener noreferrer"
              >
                PC 오피스 열기 ↗
              </a>
              <small>PC의 업무 기록과 웹 ERP는 별도로 보관됩니다.</small>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
