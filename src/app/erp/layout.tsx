import type { Metadata } from "next";
import { headers } from "next/headers";
import { ErpShell } from "./ErpShell";
import { shellFor } from "@/lib/erp-access";
import { getErpStaff } from "@/lib/erp-read";
import { STAFF_ROLE_LABEL } from "@/lib/os";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "엠지미디어 ERP",
  robots: { index: false, follow: false },
};

export default async function ErpLayout({ children }: { children: React.ReactNode }) {
  const staff = await getErpStaff();
  if (!staff) return children;
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (pathname === "/erp/agent-office" && staff.role === "SUPER_ADMIN") return children;
  const shell = await shellFor(staff.role, pathname);

  return (
    <ErpShell
      staff={{ name: staff.name, roleLabel: STAFF_ROLE_LABEL[staff.role] }}
      title={shell.title}
      erp={shell.erp}
      legacy={shell.legacy}
    >
      {children}
    </ErpShell>
  );
}
