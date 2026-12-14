import { requireErpStaff } from "@/lib/erp-read";
import { firstQuery } from "@/lib/worklog";
import { isMissingWorklogTable, loadDashboard } from "@/lib/worklog-store";
import styles from "../erp.module.css";
import { DashboardBoard } from "./DashboardBoard";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireErpStaff("/erp/dashboard");
  const raw = await searchParams;
  const data = await loadDashboard(staff, { month: firstQuery(raw.month), staff: firstQuery(raw.staff) }).catch((error: unknown) => {
    if (isMissingWorklogTable(error)) return null;
    throw error;
  });
  if (!data) {
    return (
      <section className={`${styles.card} ${styles.padded}`}>
        <h1>대시보드</h1>
        <p>업무일지 저장소를 아직 적용하지 않았습니다.</p>
      </section>
    );
  }
  return <DashboardBoard {...data} />;
}
