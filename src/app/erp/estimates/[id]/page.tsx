import Link from "next/link";
import { readErpEstimate } from "@/lib/erp-read";
import styles from "../../erp.module.css";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export default async function ErpEstimatePage({ params }: PageProps<"/erp/estimates/[id]">) {
  const { id } = await params;
  const inquiry = await readErpEstimate(id);
  const received = dateFormat.format(inquiry.createdAt);
  const owner = inquiry.lead?.owner?.name;
  const fields = [
    ["고객사", inquiry.companyName],
    ["신청자", inquiry.contactName],
    ["이메일", inquiry.email],
    ["연락처", inquiry.phone],
    ["희망 납기", inquiry.dueDate],
    ...("budgetLabel" in inquiry ? [["희망 예산", inquiry.budgetLabel]] : []),
  ];

  return (
    <>
      <nav className={styles.crumb} aria-label="현재 위치">
        <Link className={styles.textLink} href="/erp/work">업무일정표</Link>
        <span aria-hidden="true">/</span>
        <Link className={styles.textLink} href="/erp/estimates">견적 수신함</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">상세</span>
      </nav>
      <div className={styles.heading}>
        <div>
          <h1>견적 상세</h1>
          <p>
            <time dateTime={inquiry.createdAt.toISOString()}>{received}</time> 접수
            {" "}<span className={styles.badge}>{inquiry.status || "상태 없음"}</span>
          </p>
        </div>
        <Link className={styles.button} href="/erp/estimates">목록 보기</Link>
      </div>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={`${styles.card} ${styles.padded}`}>
            <h2>접수 정보</h2>
            <p className={styles.summary}>{inquiry.serviceName || "견적 문의"}</p>
            <dl className={styles.facts}>
              {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}
            </dl>
            <div className={styles.message}>
              <h3>요청 내용</h3>
              <p>{inquiry.message || "등록된 요청 내용이 없습니다."}</p>
            </div>
          </section>
          <section className={`${styles.card} ${styles.padded}`}>
            <h2>접수 이력</h2>
            <p className={styles.muted}><time dateTime={inquiry.createdAt.toISOString()}>{received}</time> · 견적 문의 접수</p>
          </section>
        </div>
        <section className={`${styles.card} ${styles.padded}`}>
          <h2>담당 현황</h2>
          <dl className={styles.facts}>
            <div><dt>담당자</dt><dd>{owner ?? "미배정"}</dd></div>
            <div><dt>접수 상태</dt><dd>{inquiry.status || "—"}</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
