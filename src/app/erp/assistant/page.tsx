import { ASSISTANT_EXAMPLES } from "@/lib/assistant-query";
import { isMissingHistoryTable, listOwnHistory } from "@/lib/assistant-history";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "../erp.module.css";
import { AssistantPanel } from "./AssistantPanel";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const staff = await requireErpStaff("/erp/assistant");
  const history = await listOwnHistory(staff.id).catch((error: unknown) => {
    if (isMissingHistoryTable(error)) return [];
    throw error;
  });
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>검색 도우미</h1>
          <p>내 검색 이력만 보입니다.</p>
        </div>
      </div>
      <AssistantPanel examples={[...ASSISTANT_EXAMPLES]} history={history} />
    </>
  );
}
