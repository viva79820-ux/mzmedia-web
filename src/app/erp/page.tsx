import { loginDestination } from "@/lib/erp-access";
import { requireErpStaff } from "@/lib/erp-read";
import { redirect } from "next/navigation";
import styles from "./erp.module.css";

export const dynamic = "force-dynamic";

export default async function ErpPage() {
  const staff = await requireErpStaff("/erp");
  const destination = await loginDestination(staff.role, null);
  if (destination.startsWith("/erp/")) redirect(destination);

  return (
    <section className={`${styles.card} ${styles.padded}`}>
      <h1>ERP</h1>
      <p className={styles.muted}>이 권한으로 열린 ERP 화면이 없습니다. 왼쪽 기존 메뉴를 사용할 수 있습니다.</p>
    </section>
  );
}