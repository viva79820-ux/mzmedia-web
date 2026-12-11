import Link from "next/link";
import { redirect } from "next/navigation";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "./erp.module.css";

export default async function ErpPage() {
  const staff = await requireErpStaff("/erp");
  if (staff.role !== "ACCOUNTING") redirect("/erp/work");

  return (
    <section className={`${styles.card} ${styles.padded}`}>
      <h1>ERP 접근 안내</h1>
      <p className={styles.muted}>회계 계정은 이 ERP의 업무일정표와 견적을 열람할 수 없습니다.</p>
      <Link className={styles.textLink} href="/os/money">기존 회계 메뉴로 돌아가기 →</Link>
    </section>
  );
}
