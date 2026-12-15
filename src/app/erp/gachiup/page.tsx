import { accessGroup } from "@/lib/erp-access";
import { requireErpStaff } from "@/lib/erp-read";
import { notFound } from "next/navigation";
import styles from "../erp.module.css";
import { GachiupPreview } from "./GachiupPreview";

export const dynamic = "force-dynamic";

export default async function GachiupPage() {
  const staff = await requireErpStaff("/erp/gachiup");
  if (accessGroup(staff.role) !== "OWNER") notFound();

  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>가치업 엑셀 미리보기</h1>
          <p>출퇴근 엑셀을 이 브라우저에서만 읽어 시트와 열을 확인합니다. 파일은 서버로 보내지 않고 저장하지 않습니다.</p>
        </div>
      </div>
      <GachiupPreview />
    </>
  );
}
