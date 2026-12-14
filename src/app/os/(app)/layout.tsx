import { redirect } from "next/navigation";
import { OsShell } from "@/components/os/OsShell";
import { closedMenuPaths } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";

export default async function OsAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login");
  const closedPaths = await closedMenuPaths(staff.role);
  return <OsShell staff={staff} closedPaths={closedPaths}>{children}</OsShell>;
}
