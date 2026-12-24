import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffBoard } from "@/components/os/StaffBoard";
import { getSessionStaff } from "@/lib/staff-auth";

export const metadata: Metadata = {
  title: "직원 관리",
  robots: { index: false, follow: false },
};

export default async function OsStaffPage() {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login?next=%2Fos%2Fstaff");
  if (staff.role !== "SUPER_ADMIN") redirect("/os");
  return <StaffBoard canEdit currentStaffId={staff.id} />;
}
