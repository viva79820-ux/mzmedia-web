import { requireErpStaff } from "@/lib/erp-read";
import { isMissingWorklogTable, journalQuery, loadJournal } from "@/lib/worklog-store";
import styles from "../erp.module.css";
import { JournalBoard } from "./JournalBoard";

export const dynamic = "force-dynamic";

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireErpStaff("/erp/journal");
  const data = await loadJournal(staff, journalQuery(await searchParams)).catch((error: unknown) => {
    if (isMissingWorklogTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>업무일지</h1>
        <p>업무일지 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  return <JournalBoard viewerId={staff.id} {...data} />;
}
