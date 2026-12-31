import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { apiAllowed, matchPage, pageAllowed, requiresStaffSession } from "@/lib/erp-access";
import { STAFF_COOKIE, verifyStaffToken } from "@/lib/staff-auth";
import type { StaffRole } from "@/generated/prisma/client";

async function staffRole(request: NextRequest): Promise<StaffRole | null> {
  const token = request.cookies.get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const session = await verifyStaffToken(token);
  if (!session) return null;
  const staff = await prisma.staff.findUnique({
    where: { id: session.id },
    select: { role: true, active: true },
  });
  if (!staff?.active) return null;
  return staff.role;
}

export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });

  const { pathname } = request.nextUrl;
  if (/^\/(erp|os)(\/|$)/.test(pathname) &&
      pathname !== "/os/login" && pathname !== "/os/wages") {
    if (!["GET", "HEAD"].includes(request.method)) return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(new URL("/os/wages", request.url));
  }
  if (/^\/api\/(erp|os)(\/|$)/.test(pathname) &&
      !["/api/os/auth/login", "/api/os/auth/logout"].includes(pathname)) {
    return NextResponse.json({ ok: false }, { status: 404 });
  }
  const isOsPage =
    (pathname === "/os" || pathname.startsWith("/os/")) &&
    !pathname.startsWith("/os/login") &&
    !pathname.startsWith("/os/signup");
  const isOfficePage = pathname === "/office" || pathname.startsWith("/office/");
  const page = matchPage(pathname);
  const api = pathname.startsWith("/api/");
  if (!isOsPage && !isOfficePage && !page && !api) return next();

  const deny = () =>
    api
      ? NextResponse.json({ ok: false, message: "이 화면을 열 수 없습니다." }, { status: 403 })
      : new NextResponse("페이지를 찾을 수 없습니다.", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });

  const role = await staffRole(request);
  if (!role) {
    if (isOsPage || isOfficePage) {
      const login = new URL("/os/login", request.url);
      login.searchParams.set("next", pathname);
      return NextResponse.redirect(login);
    }
    if (requiresStaffSession(pathname)) return deny();
    return next();
  }

  if (api) {
    if (!(await apiAllowed(role, pathname))) return deny();
    return next();
  }

  if (page && !(await pageAllowed(role, pathname))) return deny();
  return next();
}

export const config = {
  matcher: ["/erp/:path*", "/os/:path*", "/api/erp/:path*", "/api/os/:path*", "/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
