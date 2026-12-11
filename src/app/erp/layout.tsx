import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ErpNav } from "./ErpNav";
import { canReadEstimates, getErpStaff } from "@/lib/erp-read";
import { STAFF_ROLE_LABEL } from "@/lib/os";
import styles from "./erp.module.css";

export const metadata: Metadata = {
  title: "엠지미디어 ERP",
  robots: { index: false, follow: false },
};

export default async function ErpLayout({ children }: { children: React.ReactNode }) {
  const staff = await getErpStaff();
  // Pages enforce access independently and know the exact return destination.
  if (!staff) return children;

  return (
    <div className={styles.frame}>
      <header className={styles.top}>
        <Link href="/erp" className={styles.brand}>
          <Image src="/brand/mz-mark.webp" alt="" width={42} height={18} />
          <span>엠지미디어</span><strong>ERP</strong>
        </Link>
        <div className={styles.identity}>
          <strong>{staff.name}</strong><span>{STAFF_ROLE_LABEL[staff.role]}</span>
          <Link className={styles.textLink} href={staff.role === "ACCOUNTING" ? "/os/money" : "/os"}>
            직원 메뉴
          </Link>
        </div>
      </header>
      <div className={staff.role === "ACCOUNTING" ? undefined : styles.shell}>
        {staff.role !== "ACCOUNTING" && <ErpNav showEstimates={canReadEstimates(staff.role)} />}
        <main className={styles.workspace}>{children}</main>
      </div>
    </div>
  );
}
