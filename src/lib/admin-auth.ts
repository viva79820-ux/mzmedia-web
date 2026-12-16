import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { apiAllowed, pageAllowed, requiresStaffSession } from "@/lib/erp-access";
import { getSessionStaff } from "@/lib/staff-auth";
import { isManagerPlus } from "@/lib/os";

export const ADMIN_COOKIE = "mz_admin";
const ADMIN_DAYS = 7;

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return new TextEncoder().encode(secret);
  if (process.env.NODE_ENV !== "production") {
    return new TextEncoder().encode("mz-local-preview-secret");
  }
  throw new Error("AUTH_SECRET must be set (min 16 characters)");
}

export function getAdminPassword() {
  const password = process.env.ADMIN_PASSWORD;
  if (password && password.length >= 4) return password;
  if (process.env.NODE_ENV !== "production") return "local-office";
  throw new Error("ADMIN_PASSWORD must be set");
}

export async function createAdminToken() {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_DAYS}d`)
    .sign(getSecret());
}

export async function verifyAdminToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload.sub === "admin" && payload.role === "admin";
  } catch {
    return false;
  }
}

export async function setAdminCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_DAYS * 24 * 60 * 60,
  });
}

export async function clearAdminCookie() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function isAdminAuthed(): Promise<boolean> {
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (requiresStaffSession(pathname)) {
    const staff = await getSessionStaff();
    if (!staff) return false;
    return pathname.startsWith("/api/")
      ? apiAllowed(staff.role, pathname)
      : pageAllowed(staff.role, pathname);
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE)?.value;
  if (token && (await verifyAdminToken(token))) return true;

  const staff = await getSessionStaff();
  if (staff && (isManagerPlus(staff.role) || staff.role === "ACCOUNTING")) {
    return true;
  }
  return false;
}

export async function requireAdmin() {
  const ok = await isAdminAuthed();
  if (!ok) {
    throw new Error("UNAUTHORIZED");
  }
}

export async function requirePayrollOwner() {
  const staff = await getSessionStaff();
  if (!staff || staff.role !== "SUPER_ADMIN") throw new Error("UNAUTHORIZED");
  if (!(await apiAllowed(staff.role, "/api/admin/wages"))) throw new Error("UNAUTHORIZED");
}
