import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffBoard } from "@/components/os/StaffBoard";
import { isManagerPlus } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

export const metadata: Metadata = {
  title: "직원 관리",
  robots: { index: false, follow: false },
};

export default async function OsStaffPage() {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login?next=%2Fos%2Fstaff");
  if (!isManagerPlus(staff.role)) redirect("/os");
  return <StaffBoard canEdit={staff.role === "SUPER_ADMIN"} />;
}
