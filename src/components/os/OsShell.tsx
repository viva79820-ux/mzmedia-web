"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "@/components/os/Bell";
import { STAFF_ROLE_LABEL } from "@/lib/os";
import type { StaffRole } from "@/generated/prisma/client";

type Props = {
  staff: {
    id: string;
    name: string;
    username: string;
    role: StaffRole;
  };
};

const navItems: {
  href: string;
  label: string;
  roles?: StaffRole[];
}[] = [
  { href: "/erp", label: "ERP", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { href: "/os/calendar", label: "생산 달력" },
  { href: "/os/day", label: "하루", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { href: "/os/inbox", label: "수신함", roles: ["SUPER_ADMIN", "MANAGER"] },
  { href: "/os/ask", label: "AI 질문", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { href: "/os/drafts", label: "문서 초안", roles: ["SUPER_ADMIN", "MANAGER"] },
  { href: "/os/chat", label: "대화", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { href: "/os/dashboard", label: "대시보드", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTING"] },
  { href: "/os/notifications", label: "알림" },
  { href: "/os/tasks", label: "내 업무" },
  { href: "/os/leads", label: "영업", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { href: "/os/customers", label: "고객사", roles: ["SUPER_ADMIN", "MANAGER"] },
  { href: "/os/quotes", label: "견적", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { href: "/os/contracts", label: "계약", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "ACCOUNTING"] },
  { href: "/os/projects", label: "프로젝트" },
  { href: "/os/recurring", label: "반복업무", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { href: "/os/money", label: "금액", roles: ["SUPER_ADMIN"] },
  { href: "/os/money", label: "미수", roles: ["MANAGER", "ACCOUNTING"] },
  { href: "/os/finance/payments", label: "매출·입금", roles: ["SUPER_ADMIN"] },
  { href: "/os/finance/costs", label: "비용·원가", roles: ["SUPER_ADMIN"] },
  { href: "/os/reports", label: "경영 리포트", roles: ["SUPER_ADMIN"] },
  { href: "/os/files", label: "파일·자료" },
  { href: "/os/staff", label: "직원", roles: ["SUPER_ADMIN", "MANAGER"] },
  { href: "/os/legacy/orders", label: "레거시 오더", roles: ["SUPER_ADMIN", "MANAGER"] },
  { href: "/os/catalog", label: "상품 카탈로그", roles: ["SUPER_ADMIN"] },
  { href: "/os/wages", label: "급여명세서", roles: ["SUPER_ADMIN"] },
  { href: "/office/chat", label: "엠지몬", roles: ["SUPER_ADMIN"] },
]

export function OsShell({
  staff,
  children,
}: Props & { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const commandHome = staff.role === "SUPER_ADMIN" && pathname === "/os";

  const visible = navItems.filter(
    (item) => !item.roles || item.roles.includes(staff.role),
  );

  async function logout() {
    await fetch("/api/os/auth/logout", { method: "POST" });
    router.replace("/os/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#f4f6f9] text-ink">
      <aside className={commandHome ? "hidden" : "hidden w-60 shrink-0 border-r border-line bg-white md:flex md:flex-col"}>
        <div className="border-b border-line px-4 py-4">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted uppercase">
            MZ MEDIA OS
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">통합 운영관리</p>
        </div>
        <nav className="flex-1 space-y-0.5 p-2">
          {staff.role === "SUPER_ADMIN" && <Link href="/os" className="block rounded-lg px-3 py-2 text-sm font-semibold text-accent">업무 지시</Link>}
          {visible.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-lg px-3 py-2 text-sm ${
                  active
                    ? "bg-accent/10 font-semibold text-accent"
                    : "text-ink-soft hover:bg-paper"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-3">
          <p className="text-sm font-medium text-ink">{staff.name}</p>
          <p className="text-xs text-muted">
            {STAFF_ROLE_LABEL[staff.role]} · {staff.username.includes("@") ? staff.username : `@${staff.username}`}
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-2 text-xs font-semibold text-accent"
          >
            로그아웃
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line bg-white px-4 py-3 md:px-6">
          <div className="md:hidden">
            <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">
              MZ MEDIA OS
            </p>
          </div>
          {commandHome && (
            <details className="relative mr-3 text-sm">
              <summary className="cursor-pointer font-semibold text-ink">업무 메뉴</summary>
              <nav aria-label="ERP 업무 메뉴" className="absolute left-0 z-20 mt-2 grid max-h-[65vh] w-56 gap-1 overflow-auto rounded-xl border border-line bg-white p-3 shadow-lg">
                {visible.map(item => <Link key={item.href} href={item.href} className="rounded px-2 py-1 hover:bg-paper">{item.label}</Link>)}
                <button type="button" className="px-2 py-1 text-left text-accent" onClick={logout}>로그아웃</button>
              </nav>
            </details>
          )}
          <div className={commandHome ? "hidden" : "flex max-w-[70%] flex-wrap gap-2 md:hidden"}>
            {visible.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full border border-line px-2.5 py-1 text-xs"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Bell />
            <Link href="/" className="text-xs text-muted hover:text-ink">
              홈페이지 →
            </Link>
          </div>
        </header>
        <main className="flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
