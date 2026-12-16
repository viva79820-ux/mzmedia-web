import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { WageBoard } from "@/components/WageBoard";
import { pageAllowed } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";
import { koreaToday } from "@/lib/wages";

export const metadata: Metadata = {
  title: "급여명세서",
  robots: { index: false, follow: false },
};

export default async function AdminWagesPage() {
  const staff = await getSessionStaff();
  if (!staff || !(await pageAllowed(staff.role, "/admin/wages"))) notFound();

  const today = koreaToday();

  return (
    <section className="bg-paper py-8 md:py-10">
      <div className="mx-auto w-[min(1280px,calc(100%-1.5rem))] space-y-4">
        <AdminNav />
        <WageBoard initialYear={today.year} initialMonth={today.month} />
      </div>
    </section>
  );
}
