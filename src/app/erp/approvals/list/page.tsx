import Link from "next/link";
import { isMissingApprovalTable, loadList } from "@/lib/approval-store";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "../../erp.module.css";

export const dynamic = "force-dynamic";

export default async function ApprovalListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireErpStaff("/erp/approvals/list");
  const data = await loadList(staff, await searchParams).catch((error: unknown) => {
    if (isMissingApprovalTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>결재 리스트</h1>
        <p>결재 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  const years = [...new Set([data.filter.year - 1, data.filter.year, data.filter.year + 1, 2026])].sort((a, b) => a - b);
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>결재 리스트</h1>
          <p>본인이 올리거나 결재선에 있는 문서</p>
        </div>
      </div>
      <article className={styles.card}>
        <form className={styles.assignmentRow} method="get" style={{ padding: 12 }}>
          <label className={styles.field}>
            <span>연</span>
            <select name="year" defaultValue={String(data.filter.year)}>
              {years.map((year) => <option key={year}>{year}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>월</span>
            <select name="month" defaultValue={data.filter.month ? String(data.filter.month) : ""}>
              <option value="">전체</option>
              {Array.from({ length: 12 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>일</span>
            <select name="day" defaultValue={data.filter.day ? String(data.filter.day) : ""}>
              <option value="">전체</option>
              {Array.from({ length: 31 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>양식</span>
            <select name="form" defaultValue={data.filter.formKey}>
              <option value="">전체</option>
              {data.forms.map((form) => <option key={form.key} value={form.key}>{form.name}</option>)}
            </select>
          </label>
          <button className={styles.button} type="submit">조회</button>
        </form>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>문서번호</th>
                <th>양식</th>
                <th>제목</th>
                <th>상신자</th>
                <th>상신일</th>
                <th>현재 단계</th>
                <th>상태</th>
                <th>최종 처리일</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 ? (
                <tr><td colSpan={8}>이 조건의 문서가 없습니다.</td></tr>
              ) : data.rows.map((row) => (
                <tr key={row.id}>
                  <td><Link href={`/erp/approvals/list/${row.id}`}>{row.number}</Link></td>
                  <td>{row.formName}</td>
                  <td>{row.title}</td>
                  <td>{row.submitter}</td>
                  <td>{row.submittedOn}</td>
                  <td>{row.step}</td>
                  <td><span className={styles.badge}>{row.status}</span></td>
                  <td>{row.closedOn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </>
  );
}
