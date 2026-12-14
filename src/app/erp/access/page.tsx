import { notFound } from "next/navigation";
import { accessGroup, accessRows } from "@/lib/erp-access";
import { requireErpStaff } from "@/lib/erp-read";
import { AccessEditor } from "./AccessEditor";
import styles from "../erp.module.css";

export const dynamic = "force-dynamic";

export default async function ErpAccessPage() {
  const staff = await requireErpStaff("/erp/access");
  if (accessGroup(staff.role) !== "OWNER") notFound();
  const rows = await accessRows();

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>페이지 권한 설정</h1>
          <p>표시를 끄면 그 그룹의 메뉴, 주소, 연결 API가 막힙니다. 준비 중인 화면은 메뉴에 나오지 않습니다.</p>
        </div>
      </div>
      <AccessEditor rows={rows} />
    </>
  );
}
