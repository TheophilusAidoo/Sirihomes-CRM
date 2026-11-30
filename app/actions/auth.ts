"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { sql } from "@/lib/db";
import { createSessionToken, getSession, SESSION_COOKIE } from "@/lib/auth";

const schema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Password is required") });

export async function loginAction(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const parsed = schema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;
  const [u] = await sql`select u.id, u.employee_id, u.password_hash, u.is_active, u.locked_until, u.token_version, e.status emp_status
    from users u join employees e on e.id = u.employee_id where u.email = ${email} and e.deleted_at is null`;
  const generic = "Invalid email or password.";
  if (!u) { await bcrypt.compare(password, "$2a$12$abcdefghijklmnopqrstuuJ0wL8hQ9b0mB7pZ8x1i4yJ8h6Z1mZ6e"); return { error: generic }; }
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { error: "Too many failed attempts. Try again in 15 minutes." };
  const ok = await bcrypt.compare(password, u.password_hash);
  if (ok) await sql`update users set last_login_at = now(), failed_logins = 0, locked_until = null where id = ${u.id}`;
  else await sql`update users set locked_until = case when failed_logins + 1 >= 5 then now() + interval 15 minute else locked_until end, failed_logins = failed_logins + 1 where id = ${u.id}`;
  if (!ok) return { error: generic };
  if (!u.is_active || ["inactive", "suspended", "resigned"].includes(u.emp_status)) return { error: "Your account is disabled. Contact your administrator." };
  const token = await createSessionToken(u.id, u.token_version);
  const h = await headers();
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && h.get("x-forwarded-proto") !== "http", path: "/", maxAge: 60 * 60 * 12 });
  await sql`insert into activity_logs (actor_id, entity, entity_id, action, description, ip) values (${u.employee_id}, 'auth', ${u.id}, 'login', 'Signed in', ${h.get("x-forwarded-for")?.split(",")[0] ?? null})`;
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function logoutAction() {
  const me = await getSession();
  if (me) await sql`insert into activity_logs (actor_id, entity, entity_id, action, description) values (${me.employeeId}, 'auth', ${me.id}, 'logout', 'Signed out')`;
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
