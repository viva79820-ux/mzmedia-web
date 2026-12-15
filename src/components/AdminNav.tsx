import { pageAllowed } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";
import { AdminNavBar } from "@/components/AdminNavBar";

const BOARDS = [
  { href: "/admin/orders", label: "오더 관리" },
  { href: "/admin/products", label: "상품 관리" },
  { href: "/admin/inquiries", label: "견적 문의" },
  { href: "/admin/wages", label: "급여명세서" },
] as const;

export async function AdminNav() {
  const staff = await getSessionStaff();
  const items: { href: string; label: string }[] = [];
  if (staff) {
    for (const item of BOARDS) {
      if (await pageAllowed(staff.role, item.href)) items.push(item);
    }
  }
  items.push({ href: "/os", label: "업무" });
  return <AdminNavBar items={items} />;
}
