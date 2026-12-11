"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const links = [
  { href: "/services", label: "서비스" },
  { href: "/work", label: "작업 사례" },
  { href: "/about", label: "회사 소개" },
] as const;

export function CustomerHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 801px)");
    function closeOnDesktop() {
      if (desktop.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButtonRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function current(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function closeMenu() {
    setOpen(false);
  }

  return (
    <header className="site-header">
      <div className="site-shell header-inner">
        <Link href="/" className="brand" aria-label="엠지미디어 홈" onClick={closeMenu}>
          <Image
            className="brand-mark"
            src="/brand/mz-mark.webp"
            alt=""
            width={47}
            height={19}
            priority
          />
          <span>엠지미디어</span>
        </Link>
        <nav className="main-nav" aria-label="주 메뉴">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={current(link.href) ? "page" : undefined}
              onClick={closeMenu}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <Link href="/estimate" className="button button-header" onClick={closeMenu}>
          견적 문의 <span aria-hidden="true">↗</span>
        </Link>
        <button
          ref={menuButtonRef}
          type="button"
          className="menu-button"
          aria-expanded={open}
          aria-controls="customer-menu"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "닫기" : "메뉴"}
        </button>
      </div>
      {open ? (
        <div id="customer-menu" className="mobile-menu">
          <nav className="site-shell" aria-label="모바일 메뉴">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current(link.href) ? "page" : undefined}
                onClick={closeMenu}
              >
                {link.label}
              </Link>
            ))}
            <Link href="/ask" onClick={closeMenu}>AI에게 물어보기</Link>
            <Link href="/estimate" className="button button-header" onClick={closeMenu}>
              견적 문의 <span aria-hidden="true">↗</span>
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
