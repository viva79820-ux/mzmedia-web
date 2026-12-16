import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { WageBoard } from "@/components/WageBoard";
import { pageAllowed } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";
import { koreaToday } from "@/lib/wages";

export const metadata: Metadata = {
  title: "급여명세서",
  robots: { index: false, follow: false },
};

export default async function OsWagesPage() {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login");
  if (!(await pageAllowed(staff.role, "/os/wages"))) notFound();
  const today = koreaToday();
  return <WageBoard initialYear={today.year} initialMonth={today.month} />;
}
