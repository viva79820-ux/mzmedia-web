"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./erp.module.css";

type MenuLink = { href: string; label: string; exact?: boolean };
type Group = { group: string; links: MenuLink[] };

function active(pathname: string, link: MenuLink) {
  if (link.exact) return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

export function ErpShell({
  staff,
  title,
  erp,
  legacy,
  children,
}: {
  staff: { name: string; roleLabel: string };
  title: string;
  erp: MenuLink[];
  legacy: Group[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const workBoard = pathname === "/erp/work";
  const currentLink = [...erp, ...legacy.flatMap((group) => group.links)]
    .filter((link) => active(pathname, link))
    .sort((left, right) => right.href.length - left.href.length)[0];
  const screenTitle = currentLink?.label ?? title;

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function logout() {
    await fetch("/api/os/auth/logout", { method: "POST" });
    router.replace("/os/login");
    router.refresh();
  }

  function nav(onPick?: () => void) {
    return (
      <>
        <p className={styles.navLabel}>ERP</p>
        <nav aria-label="ERP 메뉴">
          {erp.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active(pathname, link) ? "page" : undefined}
              onClick={onPick}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {legacy.length > 0 && (
          <div className={styles.legacy}>
            <p className={styles.navLabel}>기존 메뉴</p>
            {legacy.map((group) => (
              <details key={group.group} open className={styles.group}>
                <summary>{group.group}</summary>
                <nav aria-label={group.group}>
                  {group.links.map((link) => (
                    <Link
                      key={`${link.label}:${link.href}`}
                      href={link.href}
                      aria-current={active(pathname, link) ? "page" : undefined}
                      onClick={onPick}
                    >
                      {link.label}
                    </Link>
                  ))}
                </nav>
              </details>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <div className={workBoard ? `${styles.frame} ${styles.workShell}` : styles.frame}>
      <header className={styles.top} data-owner-office={pathname === "/erp/agent-office" || undefined}>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls="erp-nav-drawer"
          onClick={() => setOpen(true)}
        >
          {workBoard ? (
            <>
              <span className={styles.menuFull}>ERP 메뉴</span>
              <span className={styles.menuShort}>메뉴</span>
            </>
          ) : "메뉴"}
        </button>
        <Link href="/erp" className={styles.brand}>
          <Image src="/brand/mz-mark.webp" alt="" width={42} height={18} />
          <span>엠지미디어</span><strong>ERP</strong>
        </Link>
        <p className={styles.screenTitle}>{screenTitle}</p>
        <div className={styles.identity}>
          <strong>{staff.name}</strong>
          <span>{staff.roleLabel}</span>
          <button type="button" className={styles.textLink} onClick={() => logout().catch(() => undefined)}>
            로그아웃
          </button>
          <Link className={styles.textLink} href="/">홈페이지</Link>
        </div>
      </header>
      <div className={styles.app}>
        <aside className={styles.nav}>{nav()}</aside>
        {open && (
          <div className={styles.drawer}>
            <button type="button" aria-label="메뉴 닫기" className={styles.backdrop} onClick={() => setOpen(false)} />
            <aside id="erp-nav-drawer" role="dialog" aria-modal="true" aria-label="ERP 메뉴" className={styles.drawerPanel}>
              {nav(() => setOpen(false))}
            </aside>
          </div>
        )}
        <main className={styles.workspace}>{children}</main>
      </div>
    </div>
  );
}
