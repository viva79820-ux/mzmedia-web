import "server-only";

import type { StaffRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export const ACCESS_GROUPS = ["OWNER", "MANAGER", "STAFF"] as const;
export type AccessGroup = (typeof ACCESS_GROUPS)[number];

export const ACCESS_GROUP_LABEL: Record<AccessGroup, string> = {
  OWNER: "대표",
  MANAGER: "관리자",
  STAFF: "사원",
};

const MENU_GROUPS = ["업무", "영업", "돈", "관리"] as const;
type MenuGroup = (typeof MENU_GROUPS)[number];

type Flags = Record<AccessGroup, boolean>;

export type MenuLink = { href: string; label: string; exact?: boolean };

type PageDef = {
  key: string;
  label: string;
  path: string;
  exact?: boolean;
  api: string[];
  kind: "new" | "existing";
  ready: boolean;
  menu: "erp" | MenuGroup | null;
  order: number;
  roles?: StaffRole[];
  defaults: Flags;
  lockOwner?: boolean;
  lockOthersOff?: boolean;
  menuLabel?: (role: StaffRole) => string;
};

const ALL: Flags = { OWNER: true, MANAGER: true, STAFF: true };
const OWNER_ONLY: Flags = { OWNER: true, MANAGER: false, STAFF: false };

const SA = "SUPER_ADMIN" as const;
const MG = "MANAGER" as const;
const EM = "EMPLOYEE" as const;
const FR = "FREELANCER" as const;
const AC = "ACCOUNTING" as const;

function fromRoles(roles?: StaffRole[]): Flags {
  if (!roles) return ALL;
  return {
    OWNER: roles.includes(SA),
    MANAGER: roles.includes(MG),
    STAFF: roles.some((role) => role === EM || role === FR || role === AC),
  };
}

function legacy(
  order: number,
  key: string,
  label: string,
  path: string,
  menu: MenuGroup | "erp",
  extra: Partial<PageDef> = {},
): PageDef {
  const { defaults, api, ...rest } = extra;
  return {
    key,
    label,
    path,
    api: api ?? [],
    kind: "existing",
    ready: true,
    menu,
    order,
    defaults: defaults ?? fromRoles(extra.roles),
    ...rest,
  };
}

function parked(
  order: number,
  key: string,
  label: string,
  path: string,
  extra: Partial<PageDef> = {},
): PageDef {
  const { defaults, api, ...rest } = extra;
  return {
    key,
    label,
    path,
    api: api ?? [],
    kind: "existing",
    ready: true,
    menu: null,
    order,
    defaults: defaults ?? OWNER_ONLY,
    ...rest,
  };
}

export const OWNER_OFFICE = "/erp/agent-office";

const PAGES: PageDef[] = [
  { key: "erp-agent-office", label: "에이전트 오피스", path: OWNER_OFFICE, api: ["/api/erp/agent-office"], kind: "new", ready: true,
    menu: "erp", order: 11, roles: [SA], defaults: OWNER_ONLY, lockOwner: true, lockOthersOff: true },
  { key: "erp-calendar", label: "근태 달력", path: "/erp/calendar", api: ["/api/erp/calendar"], kind: "new", ready: true, menu: "erp", order: 10, defaults: ALL },
  { key:"erp-research",label:"뉴스·사내교육",path:"/erp/research",api:[],kind:"new",ready:true,menu:"erp",order:14,roles:[SA,MG,EM,AC],defaults:ALL },
  { key: "erp-journal", label: "업무일지", path: "/erp/journal", api: ["/api/erp/journal"], kind: "new", ready: true, menu: "erp", order: 15, defaults: ALL },
  { key: "erp-dashboard", label: "대시보드", path: "/erp/dashboard", api: ["/api/erp/dashboard"], kind: "new", ready: true, menu: "erp", order: 20, defaults: ALL },
  { key: "erp-work", label: "업무일정표", path: "/erp/work", api: ["/api/erp/tasks"], kind: "new", ready: true, menu: "erp", order: 30, defaults: ALL },
  { key: "erp-approvals", label: "결재", path: "/erp/approvals", api: ["/api/erp/approvals"], kind: "new", ready: true, menu: "erp", order: 40, defaults: ALL },
  { key: "erp-approval-list", label: "결재 리스트", path: "/erp/approvals/list", api: ["/api/erp/approvals/list"], kind: "new", ready: true, menu: "erp", order: 50, defaults: ALL },
  { key: "erp-leave", label: "연차/휴가", path: "/erp/leave", api: ["/api/erp/leave"], kind: "new", ready: true, menu: "erp", order: 60, defaults: ALL },
  { key: "erp-staff", label: "사원 목록", path: "/erp/staff", api: ["/api/erp/staff"], kind: "new", ready: true, menu: "erp", order: 70, defaults: OWNER_ONLY },
  { key: "erp-payroll", label: "월급 리스트", path: "/erp/payroll", api: ["/api/erp/payroll"], kind: "new", ready: false, menu: "erp", order: 80, defaults: OWNER_ONLY },
  { key: "erp-gachiup", label: "가치업 엑셀", path: "/erp/gachiup", api: [], kind: "new", ready: true, menu: "erp", order: 85, defaults: OWNER_ONLY, lockOthersOff: true },
  { key: "erp-assistant", label: "검색 도우미", path: "/erp/assistant", api: ["/api/erp/assistant"], kind: "new", ready: true, menu: "erp", order: 90, defaults: ALL },
  { key: "erp-access", label: "페이지 권한 설정", path: "/erp/access", api: ["/api/erp/access"], kind: "new", ready: true, menu: "erp", order: 100, defaults: OWNER_ONLY, lockOwner: true, lockOthersOff: true },
  { key: "erp-forms", label: "양식 관리", path: "/erp/approvals/forms", api: ["/api/erp/approvals/forms"], kind: "new", ready: true, menu: null, order: 110, defaults: OWNER_ONLY },
  { key: "erp-estimates", label: "견적 수신함", path: "/erp/estimates", api: ["/api/erp/estimates"], kind: "new", ready: true, menu: "erp", order: 120, defaults: ALL },

  legacy(1000, "os-home", "업무 지시", "/os", "업무", { exact: true, roles: [SA], api: ["/api/os/command"] }),
  legacy(1010, "os-calendar", "생산 달력", "/os/calendar", "업무", { api: ["/api/os/calendar"] }),
  legacy(1020, "os-day", "하루", "/os/day", "업무", { roles: [SA, MG, EM, FR] }),
  legacy(1030, "os-inbox", "수신함", "/os/inbox", "업무", { roles: [SA, MG], api: ["/api/os/inbox"] }),
  legacy(1040, "os-tasks", "내 업무", "/os/tasks", "업무", { api: ["/api/os/tasks"] }),
  legacy(1050, "os-recurring", "반복업무", "/os/recurring", "업무", { roles: [SA, MG, EM], api: ["/api/os/recurring"] }),
  legacy(1060, "os-drafts", "문서 초안", "/os/drafts", "업무", { roles: [SA, MG], api: ["/api/os/drafts"] }),
  legacy(1070, "os-chat", "대화", "/os/chat", "업무", { roles: [SA, MG, EM, FR, AC], api: ["/api/os/chat", "/api/os/team-chat"] }),
  legacy(1080, "os-notifications", "알림", "/os/notifications", "업무", { api: ["/api/os/notifications"] }),
  legacy(1090, "os-ask", "AI 질문", "/os/ask", "업무", { roles: [SA, MG, EM, FR], api: ["/api/os/ask"] }),
  legacy(1100, "os-dashboard", "대시보드", "/os/dashboard", "영업", { roles: [SA, MG, AC], api: ["/api/os/dashboard"] }),
  legacy(1110, "os-leads", "영업", "/os/leads", "영업", { roles: [SA, MG, EM], api: ["/api/os/leads"] }),
  legacy(1120, "os-customers", "고객사", "/os/customers", "영업", { roles: [SA, MG], api: ["/api/os/customers"] }),
  legacy(1130, "os-quotes", "견적", "/os/quotes", "영업", { roles: [SA, MG, EM], api: ["/api/os/quotes"] }),
  legacy(1140, "os-contracts", "계약", "/os/contracts", "영업", { roles: [SA, MG, EM, AC], api: ["/api/os/contracts"] }),
  legacy(1150, "os-projects", "프로젝트", "/os/projects", "영업", { api: ["/api/os/projects"] }),
  legacy(1160, "os-money", "금액·미수", "/os/money", "돈", {
    roles: [SA, MG, AC],
    api: ["/api/os/money"],
    menuLabel: (role) => (role === SA ? "금액" : "미수"),
  }),
  legacy(1170, "os-payments", "매출·입금", "/os/finance/payments", "돈", { roles: [SA], api: ["/api/os/payments"] }),
  legacy(1180, "os-costs", "비용·원가", "/os/finance/costs", "돈", { roles: [SA], api: ["/api/os/costs"] }),
  legacy(1190, "os-reports", "경영 리포트", "/os/reports", "돈", { roles: [SA], api: ["/api/os/reports"] }),
  legacy(72, "os-wages", "급여명세서", "/os/wages", "erp", {
    roles: [SA],
    api: ["/api/admin/wages", "/api/admin/workers"],
    lockOthersOff: true,
  }),
  legacy(1210, "os-staff", "직원", "/os/staff", "관리", { roles: [SA], api: ["/api/os/staff"], lockOthersOff: true }),
  legacy(1220, "os-files", "파일·자료", "/os/files", "관리", { api: ["/api/os/files"] }),
  legacy(1230, "os-catalog", "상품 카탈로그", "/os/catalog", "관리", { roles: [SA] }),
  legacy(1240, "os-legacy-orders", "레거시 오더", "/os/legacy/orders", "관리", { roles: [SA, MG], api: ["/api/os/legacy"] }),
  legacy(1250, "office-chat", "이전 업무 대화", "/office/chat", "관리", { roles: [SA], api: ["/api/office/chat"] }),

  parked(2000, "office-home", "엠지 오피스 홈", "/office", { exact: true, api: ["/api/office/summary", "/api/office/briefs"] }),
  parked(2010, "office-erp", "오피스 대시보드", "/office/erp", { api: ["/api/office/erp", "/api/office/ledger"] }),
  parked(2020, "office-payments", "수금·미수", "/office/erp/payments", { api: ["/api/office/erp/payments"] }),
  parked(2030, "office-costs", "지출", "/office/erp/costs", { api: ["/api/office/erp/costs"] }),
  parked(2040, "office-asks", "AI에게 물어보기", "/office/asks", { api: ["/api/office/asks"] }),
  parked(2050, "office-inquiries", "1:1 문의", "/office/inquiries", { api: ["/api/office/inquiries"] }),
  parked(2060, "office-backend", "담당", "/office/backend", { api: ["/api/office/backend"] }),
  parked(2070, "office-improve", "개선", "/office/improve", { api: ["/api/office/improvements"] }),
  parked(2080, "office-memory", "메모리", "/office/memory", { api: ["/api/office/memory"] }),
  parked(2090, "office-morning", "모닝", "/office/morning", { api: ["/api/office/morning"] }),
  parked(2100, "office-package", "패키지", "/office/package", { api: ["/api/office/packages"] }),
  parked(2110, "office-pm", "PM 베타", "/office/pm-beta", { api: ["/api/office/pm-beta"] }),
  parked(2120, "office-week", "위크", "/office/week", { api: ["/api/office/week"] }),
  parked(2130, "office-work", "워크", "/office/work", { api: ["/api/office/work"] }),
  parked(2140, "office-agent", "에이전트", "/office/agent", { api: ["/api/office/agents", "/api/office/jobs"] }),
  parked(2200, "admin-orders", "오더 관리", "/admin/orders", { api: ["/api/admin/orders"] }),
  parked(2210, "admin-products", "상품 관리", "/admin/products", { api: ["/api/admin/products"] }),
  parked(2220, "admin-inquiries", "견적 문의", "/admin/inquiries", { api: ["/api/admin/inquiries"] }),
  parked(2230, "admin-wages", "급여명세서", "/admin/wages", {
    api: ["/api/admin/wages", "/api/admin/workers"],
    lockOthersOff: true,
  }),
];

const SHARED_ADMIN_BOARDS = new Set(["admin-orders", "admin-products", "admin-inquiries", "admin-wages"]);

function checkRegistry() {
  const keys = new Set<string>();
  for (const page of PAGES) {
    if (keys.has(page.key)) throw new Error(`duplicate page key ${page.key}`);
    keys.add(page.key);
  }
  const access = PAGES.find((page) => page.key === "erp-access");
  const staff = PAGES.find((page) => page.key === "erp-staff");
  const payroll = PAGES.find((page) => page.key === "erp-payroll");
  const work = PAGES.find((page) => page.key === "erp-work");
  const journal = PAGES.find((page) => page.key === "erp-journal");
  const dashboard = PAGES.find((page) => page.key === "erp-dashboard");
  if (!access?.lockOwner || !access.lockOthersOff) throw new Error("access page must stay with the owner");
  if (!staff || staff.defaults.MANAGER || staff.defaults.STAFF || !staff.defaults.OWNER) {
    throw new Error("staff list default must be owner only");
  }
  if (!payroll || payroll.ready || payroll.defaults.MANAGER || payroll.defaults.STAFF || !payroll.defaults.OWNER) {
    throw new Error("payroll default must be owner only");
  }
  const gachiup = PAGES.find((page) => page.key === "erp-gachiup");
  if (!gachiup?.ready || gachiup.path !== "/erp/gachiup" || gachiup.api.length > 0 || !gachiup.lockOthersOff || !gachiup.defaults.OWNER || gachiup.defaults.MANAGER || gachiup.defaults.STAFF) {
    throw new Error("gachiup preview must stay owner only and off the server");
  }
  if (!work || !work.defaults.OWNER || !work.defaults.MANAGER || !work.defaults.STAFF) {
    throw new Error("work schedule default must be visible to every group");
  }
  if (!journal?.ready || !journal.defaults.OWNER || !journal.defaults.MANAGER || !journal.defaults.STAFF) {
    throw new Error("work journal default must be visible to every group");
  }
  if (!dashboard?.ready || !dashboard.defaults.OWNER || !dashboard.defaults.MANAGER || !dashboard.defaults.STAFF) {
    throw new Error("dashboard default must be visible to every group");
  }
  const calendar = PAGES.find((page) => page.key === "erp-calendar");
  const firstReady = PAGES.filter((page) => page.ready && page.menu === "erp").sort((a, b) => a.order - b.order)[0];
  if (!calendar?.ready || !calendar.defaults.OWNER || !calendar.defaults.MANAGER || !calendar.defaults.STAFF) {
    throw new Error("attendance calendar must be ready for every group");
  }
  if (firstReady?.key !== "erp-calendar") throw new Error("the first ready ERP screen must be the attendance calendar");
  const approvals = PAGES.find((page) => page.key === "erp-approvals");
  const approvalList = PAGES.find((page) => page.key === "erp-approval-list");
  const forms = PAGES.find((page) => page.key === "erp-forms");
  if (!approvals?.ready || !approvals.defaults.OWNER || !approvals.defaults.MANAGER || !approvals.defaults.STAFF) {
    throw new Error("approval compose default must be visible to every group");
  }
  if (!approvalList?.ready || !approvalList.defaults.OWNER || !approvalList.defaults.MANAGER || !approvalList.defaults.STAFF) {
    throw new Error("approval list default must be visible to every group");
  }
  if (!forms?.ready || forms.menu || !forms.defaults.OWNER || forms.defaults.MANAGER || forms.defaults.STAFF) {
    throw new Error("approval forms must stay owner only and out of the menu");
  }
  const leave = PAGES.find((page) => page.key === "erp-leave");
  if (!leave?.ready || leave.path !== "/erp/leave" || !leave.defaults.OWNER || !leave.defaults.MANAGER || !leave.defaults.STAFF) {
    throw new Error("leave screen must be ready for every group");
  }
  const assistant = PAGES.find((page) => page.key === "erp-assistant");
  if (
    !assistant?.ready
    || assistant.path !== "/erp/assistant"
    || assistant.api[0] !== "/api/erp/assistant"
    || !assistant.defaults.OWNER
    || !assistant.defaults.MANAGER
    || !assistant.defaults.STAFF
  ) {
    throw new Error("search assistant must be ready for every group");
  }
  for (const key of ["os-wages", "admin-wages", "os-staff"]) {
    const page = PAGES.find((item) => item.key === key);
    if (!page?.lockOthersOff || !page.defaults.OWNER || page.defaults.MANAGER || page.defaults.STAFF) {
      throw new Error(`${key} must stay with the owner`);
    }
  }
  const payslip = PAGES.find((item) => item.key === "os-wages");
  if (payslip?.menu !== "erp" || payslip.path !== "/os/wages" || payslip.label !== "급여명세서") {
    throw new Error("the owner payslip must stay in the ERP menu");
  }
  for (const key of ["admin-orders", "admin-products", "admin-inquiries"]) {
    const page = PAGES.find((item) => item.key === key);
    if (!page || page.lockOthersOff || !page.defaults.OWNER || page.defaults.MANAGER || page.defaults.STAFF) {
      throw new Error(`${key} must stay owner by default`);
    }
  }
}

checkRegistry();

export function accessGroup(role: StaffRole): AccessGroup {
  if (role === "SUPER_ADMIN") return "OWNER";
  if (role === "MANAGER") return "MANAGER";
  return "STAFF";
}

export function cleanPath(pathname: string) {
  const path = pathname.split("?")[0].split("#")[0];
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

function covers(prefix: string, pathname: string, exact?: boolean) {
  if (exact) return pathname === prefix;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function requiresStaffSession(pathname: string) {
  const page = matchPage(pathname);
  if (page && SHARED_ADMIN_BOARDS.has(page.key)) return true;
  return matchApi(pathname).some((item) => SHARED_ADMIN_BOARDS.has(item.key));
}

export function matchPage(pathname: string) {
  const path = cleanPath(pathname);
  let best: PageDef | null = null;
  for (const page of PAGES) {
    if (!covers(page.path, path, page.exact)) continue;
    if (!best || page.path.length > best.path.length) best = page;
  }
  return best;
}

function matchApi(pathname: string) {
  const path = cleanPath(pathname);
  let best = 0;
  const hits: PageDef[] = [];
  for (const page of PAGES) {
    for (const prefix of page.api) {
      if (!covers(prefix, path)) continue;
      if (prefix.length > best) {
        best = prefix.length;
        hits.length = 0;
        hits.push(page);
      } else if (prefix.length === best) {
        hits.push(page);
      }
    }
  }
  return hits;
}

type Overrides = Map<string, boolean>;

function groupVisible(page: PageDef, role: StaffRole, overrides: Overrides) {
  const group = accessGroup(role);
  if (page.lockOwner && group === "OWNER") return true;
  if (page.lockOthersOff && group !== "OWNER") return false;
  const stored = overrides.get(`${page.key}:${group}`);
  return stored ?? page.defaults[group];
}

function roleAllows(role: StaffRole, page: PageDef) {
  if (page.key === "erp-work") return role !== "ACCOUNTING";
  if (page.key === "erp-estimates") {
    return role === "SUPER_ADMIN" || role === "MANAGER" || role === "EMPLOYEE";
  }
  if (!page.roles) return true;
  return page.roles.includes(role);
}

function canOpen(page: PageDef, role: StaffRole, overrides: Overrides, menuOnly: boolean) {
  if (!page.ready) return false;
  if (menuOnly && !page.menu) return false;
  return groupVisible(page, role, overrides) && roleAllows(role, page);
}

export async function loadOverrides(): Promise<Overrides> {
  try {
    const rows = await prisma.erpPageAccess.findMany({
      select: { pageKey: true, group: true, visible: true },
    });
    return new Map(rows.map((row) => [`${row.pageKey}:${row.group}`, row.visible]));
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
    if (code === "P2021" || code === "P2022") return new Map();
    throw error;
  }
}

export function isMissingAccessTable(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
  return code === "P2021" || code === "P2022";
}

export async function pageAllowed(role: StaffRole, pathname: string) {
  const page = matchPage(pathname);
  if (!page) return true;
  // /os stays the existing role router. 업무 지시 is owner-only, and other roles still land on homePath.
  if (page.key === "os-home" && !page.roles?.includes(role)) return true;
  return groupVisible(page, role, await loadOverrides());
}

export async function apiAllowed(role: StaffRole, pathname: string) {
  const pages = matchApi(pathname);
  if (pages.length === 0) return true;
  const overrides = await loadOverrides();
  return pages.some((page) => groupVisible(page, role, overrides));
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("://") || /[\s\\]/.test(value)) {
    return null;
  }
  const noHash = value.split("#")[0];
  const queryAt = noHash.indexOf("?");
  const path = queryAt === -1 ? noHash : noHash.slice(0, queryAt);
  const query = queryAt === -1 ? "" : noHash.slice(queryAt + 1);
  if (!/^\/[\w./-]*$/.test(path)) return null;
  if (query && !/^[\w.&%=+-]{1,200}$/.test(query)) return null;
  const clean = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return { path: clean, full: query ? `${clean}?${query}` : clean };
}

// The owner enters through either the ERP root or staff login. Respect specific deep links.
export function staffLanding(role: StaffRole, next: string | null) {
  if (role === SA && (!next || cleanPath(next) === "/erp")) return OWNER_OFFICE;
  return loginDestination(role, next);
}

export async function loginDestination(role: StaffRole, next: string | null) {
  const overrides = await loadOverrides();
  const requested = safeNext(next);
  if (requested) {
    const page = matchPage(requested.path);
    if (page && canOpen(page, role, overrides, false)) return requested.full;
  }
  const found = [...PAGES]
    .sort((a, b) => a.order - b.order)
    .find((page) => canOpen(page, role, overrides, true));
  return found?.path ?? "/os";
}

export async function shellFor(role: StaffRole, pathname: string) {
  const overrides = await loadOverrides();
  const links = PAGES.filter((page) => canOpen(page, role, overrides, true)).sort((a, b) => a.order - b.order);
  const erp = links.filter((page) => page.menu === "erp").map((page) => ({ href: page.path, label: page.label }));
  if (role === SA) erp.sort((a, b) => Number(b.href === OWNER_OFFICE) - Number(a.href === OWNER_OFFICE));
  const legacy = MENU_GROUPS.map((group) => ({
    group,
    links: links
      .filter((page) => page.menu === group)
      .map((page) => ({
        href: page.path,
        label: page.menuLabel?.(role) ?? page.label,
        exact: page.exact,
      })),
  })).filter((group) => group.links.length > 0);
  const current = matchPage(pathname);
  return { erp, legacy, title: current?.label ?? "ERP" };
}

export async function closedMenuPaths(role: StaffRole) {
  const overrides = await loadOverrides();
  return PAGES.filter((page) => {
    if (!page.menu || groupVisible(page, role, overrides)) return false;
    if (page.menu === "erp" && page.key !== "os-wages") return false;
    return true;
  }).map((page) => page.path);
}

export type AccessCell = {
  group: AccessGroup;
  label: string;
  visible: boolean;
  locked: boolean;
};

export type AccessRow = {
  key: string;
  label: string;
  path: string;
  kind: "new" | "existing";
  ready: boolean;
  cells: AccessCell[];
};

const ROLE_FOR_GROUP: Record<AccessGroup, StaffRole> = {
  OWNER: "SUPER_ADMIN",
  MANAGER: "MANAGER",
  STAFF: "EMPLOYEE",
};

export async function accessRows(): Promise<AccessRow[]> {
  const overrides = await loadOverrides();
  return [...PAGES]
    .sort((a, b) => a.order - b.order)
    .map((page) => ({
      key: page.key,
      label: page.label,
      path: page.path,
      kind: page.kind,
      ready: page.ready,
      cells: ACCESS_GROUPS.map((group) => ({
        group,
        label: ACCESS_GROUP_LABEL[group],
        visible: groupVisible(page, ROLE_FOR_GROUP[group], overrides),
        locked: Boolean((group === "OWNER" && page.lockOwner) || (group !== "OWNER" && page.lockOthersOff)),
      })),
    }));
}

export function accessWriteError(rows: { key: string; group: string; visible: boolean }[]) {
  const byKey = new Map(PAGES.map((page) => [page.key, page]));
  for (const row of rows) {
    const page = byKey.get(row.key);
    if (!page || !ACCESS_GROUPS.includes(row.group as AccessGroup)) return "권한 항목을 확인해 주세요.";
    if (page.lockOwner && row.group === "OWNER" && !row.visible) return "페이지 권한 설정은 대표에게서 끌 수 없습니다.";
    if (page.lockOthersOff && row.group !== "OWNER" && row.visible) {
      return page.key === "erp-access"
        ? "페이지 권한 설정은 대표만 열 수 있습니다."
        : "이 화면은 대표만 볼 수 있습니다.";
    }
  }
  return null;
}

export function knownAccessWrite(rows: { key: string; group: string; visible: boolean }[]) {
  const keys = new Set(PAGES.map((page) => page.key));
  return rows.filter(
    (row): row is { key: string; group: AccessGroup; visible: boolean } =>
      keys.has(row.key) && ACCESS_GROUPS.includes(row.group as AccessGroup),
  );
}
