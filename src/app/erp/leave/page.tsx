import Link from "next/link";
import { firstQuery } from "@/lib/approval";
import { isMissingApprovalTable, loadOwnLeave } from "@/lib/approval-store";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "../erp.module.css";

export const dynamic = "force-dynamic";

function countText(value: number | null) {
  return value === null ? "확인 필요" : String(value);
}

export default async function LeavePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const staff = await requireErpStaff("/erp/leave");
  const year = firstQuery((await searchParams).year);
  const data = await loadOwnLeave(staff, year).catch((error: unknown) => {
    if (isMissingApprovalTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>연차/휴가</h1>
        <p>결재 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  const listed = data.uses.reduce((sum, row) => sum + row.days, 0);
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>연차/휴가</h1>
          <p>{data.name} 본인{data.hireDate ? ` · 입사 ${data.hireDate}` : " · 입사일 확인이 필요합니다"}</p>
        </div>
      </div>
      <div className={styles.stats}>
        <article className={`${styles.card} ${styles.stat}`}><span>발생</span><strong>{countText(data.accrued)}</strong></article>
        <article className={`${styles.card} ${styles.stat}`}><span>사용</span><strong>{data.used}</strong></article>
        <article className={`${styles.card} ${styles.stat}`}><span>잔여</span><strong>{countText(data.remaining)}</strong></article>
      </div>
      <p className={styles.caption}>입사일 기준 1개월당 1개가 생성됩니다.</p>
      {listed !== data.used ? <p className={styles.caption}>겹치는 평일은 사용 합계에서 한 번만 셉니다.</p> : null}
      <form className={styles.calJump} action="/erp/leave">
        <label>
          연도
          <select name="year" aria-label="연도" defaultValue={String(data.summary.year)}>
            {data.years.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <button className={styles.button} type="submit">조회</button>
      </form>
      <p className={styles.caption}>기준일 {data.summary.asOf}. 현재 승인 기록을 조회한 값이며 저장된 확정본이 아닙니다.</p>
      <div className={styles.stats}>
        <article className={`${styles.card} ${styles.stat}`}><span>시작 잔여</span><strong>{countText(data.summary.opening)}</strong></article>
        <article className={`${styles.card} ${styles.stat}`}><span>그해 발생</span><strong>{countText(data.summary.accrued)}</strong></article>
        <article className={`${styles.card} ${styles.stat}`}><span>그해 사용</span><strong>{data.summary.used}</strong></article>
        <article className={`${styles.card} ${styles.stat}`}><span>기준일 잔여</span><strong>{countText(data.summary.remaining)}</strong></article>
      </div>
      <article className={styles.card}>
        {data.uses.length === 0 ? <p className={styles.empty}>최종 승인된 휴가가 없습니다.</p> : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr><th>날짜</th><th>일수</th><th>사유</th><th>문서</th></tr>
              </thead>
              <tbody>
                {data.uses.map((row) => (
                  <tr key={row.id}>
                    <td>{row.start} ~ {row.end}</td>
                    <td>{row.days}</td>
                    <td>{row.reason}</td>
                    <td>
                      <Link href={`/erp/approvals/list/${row.id}`} target="_blank" rel="noopener noreferrer">상세보기</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </>
  );
}
