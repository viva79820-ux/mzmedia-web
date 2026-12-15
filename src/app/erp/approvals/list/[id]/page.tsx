import Link from "next/link";
import { notFound } from "next/navigation";
import { isMissingApprovalTable, loadDetail } from "@/lib/approval-store";
import { requireErpStaff } from "@/lib/erp-read";
import { ApprovalActions } from "./ApprovalActions";
import styles from "../../../erp.module.css";

export const dynamic = "force-dynamic";

export default async function ApprovalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireErpStaff(`/erp/approvals/list/${id}`);
  const doc = await loadDetail(staff, id).catch((error: unknown) => {
    if (isMissingApprovalTable(error)) return undefined;
    throw error;
  });
  if (doc === undefined) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>결재 문서</h1>
        <p>결재 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  if (!doc) notFound();
  return (
    <>
      <p className={styles.crumb}><Link href="/erp/approvals/list">결재 리스트</Link></p>
      <div className={styles.heading}>
        <div>
          <h1>{doc.number} {doc.title}</h1>
          <p>{doc.formName} · {doc.submitter} · {doc.submittedAt}</p>
        </div>
      </div>
      <div className={styles.columns}>
        <article className={`${styles.card} ${styles.padded}`}>
          <p><span className={styles.badge}>{doc.status}</span> {doc.step}</p>
          <dl className={styles.facts}>
            {doc.fields.map((field) => (
              <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
          {doc.weekdays ? <p>평일 {doc.weekdays}일. 반차는 없습니다.</p> : null}
          {doc.outcome ? <p className={styles.caption}>{doc.outcome}</p> : null}
          <div className={styles.message}>
            <h2>본문</h2>
            <p>{doc.body || "본문이 없습니다."}</p>
          </div>
        </article>
        <article className={`${styles.card} ${styles.padded}`}>
          <h2>처리 이력</h2>
          <ol className={styles.timeline}>
            {doc.history.map((item) => (
              <li key={`${item.time}-${item.label}`}>
                <strong>{item.label}</strong>
                <time>{item.time}</time>
                {item.comment ? <span>{item.comment}</span> : null}
              </li>
            ))}
          </ol>
          <ApprovalActions id={doc.id} canApprove={doc.canApprove} canWithdraw={doc.canWithdraw} isSubmitter={doc.isSubmitter} />
        </article>
      </div>
    </>
  );
}
