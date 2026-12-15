import Link from "next/link";
import { notFound } from "next/navigation";
import { isMissingApprovalTable, loadFormEditor } from "@/lib/approval-store";
import { requireErpStaff } from "@/lib/erp-read";
import { FormEditor } from "./FormEditor";
import styles from "../../erp.module.css";

export const dynamic = "force-dynamic";

export default async function ApprovalFormsPage() {
  const staff = await requireErpStaff("/erp/approvals/forms");
  if (staff.role !== "SUPER_ADMIN") notFound();
  const data = await loadFormEditor().catch((error: unknown) => {
    if (isMissingApprovalTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>양식 관리</h1>
        <p>결재 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  return (
    <>
      <p className={styles.crumb}><Link href="/erp/approvals">결재</Link></p>
      <div className={styles.heading}>
        <div>
          <h1>양식 관리</h1>
          <p>대표만 양식 이름, 본문, 필수 항목, 결재 단계를 저장합니다.</p>
        </div>
      </div>
      <FormEditor forms={data.forms} people={data.people} />
    </>
  );
}
