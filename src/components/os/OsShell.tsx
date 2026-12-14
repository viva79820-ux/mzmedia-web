"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell } from "@/components/os/Bell";
import { STAFF_ROLE_LABEL, canUseTeamChat } from "@/lib/os";
import type { StaffRole } from "@/generated/prisma/client";

type Props = {
  staff: {
    id: string;
    name: string;
    username: string;
    role: StaffRole;
  };
};

const groups = ["업무", "영업", "돈", "관리"] as const;

const navItems: {
  group: (typeof groups)[number];
  href: string;
  label: string;
  roles?: StaffRole[];
  exact?: boolean;
}[] = [
  { group: "업무", href: "/os", label: "업무 지시", roles: ["SUPER_ADMIN"], exact: true },
  { group: "업무", href: "/erp", label: "ERP", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { group: "업무", href: "/os/calendar", label: "생산 달력" },
  { group: "업무", href: "/os/day", label: "하루", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { group: "업무", href: "/os/inbox", label: "수신함", roles: ["SUPER_ADMIN", "MANAGER"] },
  { group: "업무", href: "/os/tasks", label: "내 업무" },
  { group: "업무", href: "/os/recurring", label: "반복업무", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { group: "업무", href: "/os/drafts", label: "문서 초안", roles: ["SUPER_ADMIN", "MANAGER"] },
  { group: "업무", href: "/os/chat", label: "대화", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER", "ACCOUNTING"] },
  { group: "업무", href: "/os/notifications", label: "알림" },
  { group: "업무", href: "/os/ask", label: "AI 질문", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "FREELANCER"] },
  { group: "영업", href: "/os/dashboard", label: "대시보드", roles: ["SUPER_ADMIN", "MANAGER", "ACCOUNTING"] },
  { group: "영업", href: "/os/leads", label: "영업", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { group: "영업", href: "/os/customers", label: "고객사", roles: ["SUPER_ADMIN", "MANAGER"] },
  { group: "영업", href: "/os/quotes", label: "견적", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE"] },
  { group: "영업", href: "/os/contracts", label: "계약", roles: ["SUPER_ADMIN", "MANAGER", "EMPLOYEE", "ACCOUNTING"] },
  { group: "영업", href: "/os/projects", label: "프로젝트" },
  { group: "돈", href: "/os/money", label: "금액", roles: ["SUPER_ADMIN"] },
  { group: "돈", href: "/os/money", label: "미수", roles: ["MANAGER", "ACCOUNTING"] },
  { group: "돈", href: "/os/finance/payments", label: "매출·입금", roles: ["SUPER_ADMIN"] },
  { group: "돈", href: "/os/finance/costs", label: "비용·원가", roles: ["SUPER_ADMIN"] },
  { group: "돈", href: "/os/reports", label: "경영 리포트", roles: ["SUPER_ADMIN"] },
  { group: "돈", href: "/os/wages", label: "급여명세서", roles: ["SUPER_ADMIN"] },
  { group: "관리", href: "/os/staff", label: "직원", roles: ["SUPER_ADMIN", "MANAGER"] },
  { group: "관리", href: "/os/files", label: "파일·자료" },
  { group: "관리", href: "/os/catalog", label: "상품 카탈로그", roles: ["SUPER_ADMIN"] },
  { group: "관리", href: "/os/legacy/orders", label: "레거시 오더", roles: ["SUPER_ADMIN", "MANAGER"] },
  { group: "관리", href: "/office/chat", label: "엠지몬", roles: ["SUPER_ADMIN"] },
];

function linkClass(active: boolean, command: boolean) {
  if (active) return "bg-accent/10 font-semibold text-accent";
  if (command) return "font-semibold text-accent";
  return "text-ink-soft hover:bg-paper";
}

export function OsShell({
  staff,
  closedPaths = [],
  children,
}: Props & { closedPaths?: string[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [teamUnread, setTeamUnread] = useState(0);
  const teamChat = canUseTeamChat(staff.role);

  useEffect(() => {
    if (!teamChat) return;
    let seen = -1;
    let alive = true;

    async function poll() {
      const response = await fetch("/api/os/team-chat?unread=1");
      if (!response.ok || !alive) return;
      const data = (await response.json()) as { unread?: number };
      const unread = data.unread ?? 0;
      setTeamUnread(unread);
      if (
        seen >= 0 &&
        unread > seen &&
        document.hidden &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        new Notification("전체 직원방", { body: "새 메시지가 있습니다.", tag: "team-chat" });
      }
      seen = unread;
    }

    function onRead() {
      seen = 0;
      setTeamUnread(0);
    }

    poll().catch(() => undefined);
    const timer = window.setInterval(() => {
      poll().catch(() => undefined);
    }, 15000);
    window.addEventListener("team-chat-read", onRead);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("team-chat-read", onRead);
    };
  }, [teamChat]);

  const visible = navItems.filter(
    (item) => (!item.roles || item.roles.includes(staff.role)) && !closedPaths.includes(item.href),
  );

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  async function logout() {
    await fetch("/api/os/auth/logout", { method: "POST" });
    router.replace("/os/login");
    router.refresh();
  }

  function menu(onPick?: () => void) {
    return (
      <>
        <div className="border-b border-line px-4 py-4">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted uppercase">
            MZ MEDIA OS
          </p>
          <p className="mt-1 text-sm font-semibold text-ink">통합 운영관리</p>
        </div>
        <nav className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2" aria-label="ERP 업무 메뉴">
          {groups.map((group) => {
            const items = visible.filter((item) => item.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group}>
                <p className="px-3 py-1 text-[11px] text-muted">{group}</p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = item.exact
                      ? pathname === item.href
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={`${item.label}:${item.href}`}
                        href={item.href}
                        onClick={onPick}
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${linkClass(active, item.href === "/os")}`}
                      >
                        <span>{item.label}</span>
                        {item.href === "/os/chat" && teamUnread > 0 ? (
                          <span className="rounded-full bg-accent px-1.5 text-[10px] font-semibold text-white">
                            {teamUnread > 99 ? "99+" : teamUnread}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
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
      </>
    );
  }

  return (
    <div className="flex h-screen bg-[#f4f6f9] text-ink">
      <aside className="hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white lg:flex">
        {menu()}
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="메뉴 닫기"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside
            id="os-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="업무 메뉴"
            className="absolute inset-y-0 left-0 flex w-60 flex-col border-r border-line bg-white"
          >
            {menu(() => setMenuOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-line bg-white px-4 py-3 md:px-6">
          <button
            type="button"
            className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="os-nav-drawer"
            onClick={() => setMenuOpen(true)}
          >
            업무 메뉴
          </button>
          <div className="ml-auto flex items-center gap-3">
            <Bell />
            <Link href="/" className="text-xs text-muted hover:text-ink">
              홈페이지 →
            </Link>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
