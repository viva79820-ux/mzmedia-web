import { notFound } from "next/navigation";
import { requireErpStaff } from "@/lib/erp-read";
import { OWNER_OFFICE, shellFor } from "@/lib/erp-access";
import { AgentOffice } from "./AgentOffice";

export const dynamic = "force-dynamic";
export const metadata = { title: "에이전트 오피스 · MZ MEDIA" };

export default async function OwnerHome() {
  const staff = await requireErpStaff(OWNER_OFFICE);
  if (staff.role !== "SUPER_ADMIN") notFound();
  const menu = await shellFor(staff.role, OWNER_OFFICE);
  const paths = [
    ...menu.erp,
    ...menu.legacy.flatMap((group) => group.links),
  ].map((link) => link.href);
  const date = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
  return <AgentOffice paths={paths} date={date} />;
}
