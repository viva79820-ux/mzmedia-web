import Link from "next/link";
import { readErpEstimates } from "@/lib/erp-read";
import styles from "../erp.module.css";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});

export default async function ErpEstimatesPage() {
  const inquiries = await readErpEstimates();
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>견적 수신함</h1>
          <p>홈페이지에서 접수된 견적 문의를 최신순으로 확인합니다.</p>
        </div>
      </div>
      <section className={`${styles.card} ${styles.scroll}`} aria-label="접수된 견적 문의">
        {inquiries.length ? (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">고객사</th>
                <th scope="col">요청 서비스</th>
                <th scope="col">접수일</th>
                <th scope="col">상태</th>
                <th scope="col">담당자</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map((inquiry) => (
                <tr key={inquiry.id}>
                  <td><Link className={styles.textLink} href={`/erp/estimates/${inquiry.id}`} prefetch={false}>{inquiry.companyName || "견적 상세 보기"}</Link></td>
                  <td>{inquiry.serviceName || "—"}</td>
                  <td><time dateTime={inquiry.createdAt.toISOString()}>{dateFormat.format(inquiry.createdAt)}</time></td>
                  <td><span className={styles.badge}>{inquiry.status || "—"}</span></td>
                  <td>{inquiry.lead?.owner?.name ?? "미배정"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className={styles.empty}>열람할 수 있는 견적 문의가 없습니다.</p>}
      </section>
    </>
  );
}
