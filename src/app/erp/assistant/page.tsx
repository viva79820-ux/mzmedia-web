import { ASSISTANT_EXAMPLES } from "@/lib/assistant-query";
import { requireErpStaff } from "@/lib/erp-read";
import styles from "../erp.module.css";
import { AssistantPanel } from "./AssistantPanel";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  await requireErpStaff("/erp/assistant");
  return (
    <>
      <div className={styles.heading}>
        <div>
          <h1>검색 도우미</h1>
          <p>내 대화만 보입니다. 이번 질문과 답만 이 화면에 남습니다.</p>
        </div>
      </div>
      <AssistantPanel examples={[...ASSISTANT_EXAMPLES]} />
    </>
  );
}
