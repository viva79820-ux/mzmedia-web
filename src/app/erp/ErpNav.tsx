"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./erp.module.css";

const links = [
  { href: "/erp/work", label: "업무일정표", icon: styles.calendarIcon },
  { href: "/erp/estimates", label: "견적 수신함", icon: styles.inboxIcon },
];

export function ErpNav({ showEstimates }: { showEstimates: boolean }) {
  const pathname = usePathname();
  return (
    <aside className={styles.sidebar}>
      <nav aria-label="ERP 메뉴">
        {links.slice(0, showEstimates ? 2 : 1).map(({ href, label, icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}
          >
            <span className={icon} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
