"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./PhoneConsultModal.module.css";

const PHONE_DISPLAY = "010-4788-2336";
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

function selectNumber(node: HTMLElement | null) {
  if (!node) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function PhoneConsultModal() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLParagraphElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!window.matchMedia(FINE_POINTER).matches) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[href^="tel:"]');
      if (!(link instanceof HTMLElement)) return;
      event.preventDefault();
      event.stopPropagation();
      triggerRef.current = link;
      setCopied(false);
      setOpen(true);
    }

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!open) return;

    closeButtonRef.current?.focus();

    function close() {
      setOpen(false);
      triggerRef.current?.focus();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(PHONE_DISPLAY);
      setCopied(true);
    } catch {
      selectNumber(numberRef.current);
    }
  }

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-consult-title"
      >
        <div className={styles.head}>
          <h2 id="phone-consult-title" className={styles.title}>
            전화 상담
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.iconClose}
            aria-label="닫기"
            onClick={close}
          >
            ×
          </button>
        </div>
        <p ref={numberRef} className={styles.number}>
          {PHONE_DISPLAY}
        </p>
        <p className={styles.hint}>휴대폰으로 전화해 주세요</p>
        <div className={styles.actions}>
          <button type="button" className={styles.copy} onClick={copyNumber}>
            {copied ? "복사됨" : "번호 복사"}
          </button>
          <button type="button" className={styles.close} onClick={close}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
