import { isIsoDate } from "@/lib/approval";
import { isMissingApprovalTable, loadComposer } from "@/lib/approval-store";
import { requireErpStaff } from "@/lib/erp-read";
import { ApprovalComposer } from "./ApprovalComposer";
import styles from "../erp.module.css";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const staff = await requireErpStaff("/erp/approvals");
  const query = await searchParams;
  const initialDate = typeof query.date === "string" && isIsoDate(query.date) ? query.date : "";
  const data = await loadComposer(staff).catch((error: unknown) => {
    if (isMissingApprovalTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>결재</h1>
        <p>결재 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>결재</h1>
          <p>양식을 고르고 상신합니다.</p>
        </div>
      </div>
      <ApprovalComposer
        owner={data.owner}
        staffName={data.staffName}
        staffTitle={data.staffTitle}
        forms={data.forms}
        initialDate={initialDate}
        balance={data.balance}
      />
    </>
  );
}
