import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { cache } from "react";
import { sql } from "./db";
import type { Permission } from "./permissions";

export const SESSION_COOKIE = "tlp_session";
const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
};

export type SessionUser = {
  id: string; employeeId: string; email: string; fullName: string; avatarUrl: string | null;
  roleId: number; roleKey: string; roleName: string; permissions: string[];
};

export async function createSessionToken(userId: string, tokenVersion: number) {
  return new SignJWT({ v: tokenVersion }).setProtectedHeader({ alg: "HS256" }).setSubject(userId)
    .setIssuedAt().setExpirationTime("12h").sign(secret());
}
export async function verifySessionToken(token: string) {
  try { return (await jwtVerify(token, secret())).payload as { sub: string; v: number }; } catch { return null; }
}

export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.sub) return null;
  const [u] = await sql`select u.id, u.employee_id, u.email, u.is_active, u.token_version, r.id role_id, r.\`key\` role_key, r.name role_name,
      e.full_name, e.avatar_url, e.status emp_status, (select group_concat(rp.permission_key) from role_permissions rp where rp.role_id = r.id) perms
    from users u join roles r on r.id = u.role_id join employees e on e.id = u.employee_id where u.id = ${payload.sub} and e.deleted_at is null`;
  if (!u || !u.is_active || u.token_version !== payload.v || ["inactive", "suspended", "resigned"].includes(u.emp_status)) return null;
  return {
    id: u.id, employeeId: u.employee_id, email: u.email, fullName: u.full_name, avatarUrl: u.avatar_url,
    roleId: u.role_id, roleKey: u.role_key, roleName: u.role_name, permissions: u.perms ? String(u.perms).split(",") : [],
  };
});

export const can = (u: SessionUser | null, ...perms: Permission[]) => !!u && perms.some((p) => u.permissions.includes(p));

/** Page guard: redirect to login, or to /forbidden when missing every listed permission. */
export async function requireUser(...anyOf: Permission[]): Promise<SessionUser> {
  const u = await getSession();
  if (!u) redirect("/login");
  if (anyOf.length && !can(u, ...anyOf)) redirect("/forbidden");
  return u;
}

export class AuthError extends Error {}
/** Action guard: throws (caught by action wrapper → error toast). */
export async function actionUser(...anyOf: Permission[]): Promise<SessionUser> {
  const u = await getSession();
  if (!u) throw new AuthError("Your session has expired. Please sign in again.");
  if (anyOf.length && !can(u, ...anyOf)) throw new AuthError("You do not have permission to perform this action.");
  return u;
}
