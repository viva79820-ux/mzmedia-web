import Link from "next/link";
import { SCHEDULES } from "@/lib/erp-attendance-calc";
import { readStaffDirectory } from "@/lib/erp-attendance";
import { requireErpStaff } from "@/lib/erp-read";
import { STAFF_ROLE_LABEL } from "@/lib/os";
import styles from "../erp.module.css";
import { Avatar } from "../calendar/AttendanceForms";
import { StaffEditor } from "./StaffEditor";

export const dynamic = "force-dynamic";

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const staff = await requireErpStaff("/erp/staff");
  const query = await searchParams;
  const data = await readStaffDirectory(staff);
  const selected = data.rows.find((row) => row.id === query.id) ?? data.rows[0];

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>사원 목록</h1>
          <p>인사 카드와 시급은 대표 전용입니다. 역할 값은 계정에 그대로 저장됩니다.</p>
        </div>
      </div>
      <article className={styles.card}>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>직급</th>
                <th>이름</th>
                <th>전화번호</th>
                <th>업무시간</th>
                <th>현재 상태</th>
                <th>이메일</th>
                <th>권한</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.title || "—"}</td>
                  <td><Link className={styles.textLink} href={`/erp/staff?id=${row.id}`}>{row.name}</Link></td>
                  <td>{row.phone || "—"}</td>
                  <td>{row.hours}</td>
                  <td>
                    <span className={`${styles.badge} ${row.status === "로그인" ? styles.badgeIn : styles.badgeOut}`}>{row.status}</span>
                    {!row.active && " 비활성"}
                  </td>
                  <td>{row.email || "—"}</td>
                  <td>{row.groupLabel} · {STAFF_ROLE_LABEL[row.role]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.rows.length === 0 && <p className={styles.empty}>등록된 사원이 없습니다.</p>}
      </article>
      {selected && (
        <article className={`${styles.card} ${styles.hr}`}>
          <Avatar name={selected.name} url={selected.photoUrl} large />
          <div className={styles.stack}>
            <div>
              <strong>{selected.name}</strong>
              <p className={styles.muted}>입사일 {selected.hireDate || "—"} · {SCHEDULES[selected.schedule].label} {SCHEDULES[selected.schedule].start}–{SCHEDULES[selected.schedule].end}</p>
              {data.owner && <p className={styles.muted}>시급 {selected.hourlyWage == null ? "—" : `${selected.hourlyWage.toLocaleString("ko-KR")}원`}</p>}
            </div>
            {data.owner ? (
              <StaffEditor profile={{
                id: selected.id,
                name: selected.name,
                title: selected.title,
                phone: selected.phone,
                email: selected.email,
                hireDate: selected.hireDate,
                photoUrl: selected.photoUrl,
                schedule: selected.schedule,
                role: selected.role,
                lockRole: selected.lockRole,
                hourlyWage: selected.hourlyWage ?? null,
                department: selected.department,
                active: selected.active,
              }} />
            ) : (
              <p className={styles.muted}>조회만 됩니다. 시급은 표시하지 않습니다.</p>
            )}
          </div>
        </article>
      )}
    </>
  );
}
