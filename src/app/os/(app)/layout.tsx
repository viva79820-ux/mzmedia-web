import { notFound, redirect } from "next/navigation";
import { clearStaffCookie, getSessionStaff } from "@/lib/staff-auth";

async function logout() {
  "use server";
  await clearStaffCookie();
  redirect("/os/login");
}

export default async function OsAppLayout({ children }: { children: React.ReactNode }) {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login");
  if (staff.role !== "SUPER_ADMIN") notFound();
  return (
    <main className="mx-auto max-w-screen-2xl p-4 md:p-8 print:p-0">
      <header className="mb-6 flex items-center justify-between border-b pb-4 print:hidden">
        <strong>엠지미디어 관리자</strong>
        <form action={logout}><button type="submit" className="text-sm underline">로그아웃</button></form>
      </header>
      {children}
    </main>
  );
}
