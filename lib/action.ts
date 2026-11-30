import "server-only";
import { ZodError } from "zod";
import { AuthError } from "./auth";

export type ActionResult<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };
export class UserError extends Error {}

export async function run<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (e: any) {
    if (e?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) fieldErrors[i.path.join(".")] ??= i.message;
      return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
    }
    if (e instanceof AuthError || e instanceof UserError) return { ok: false, error: e.message };
    if (e?.code === "23505") return { ok: false, error: e.constraint_name === "leads_phone_unique" ? "A lead with this phone number already exists." : "This record already exists (duplicate value)." };
    if (e?.code === "42501") return { ok: false, error: "You are not permitted to modify this record." };
    if (e?.code === "23503") return { ok: false, error: "This record is referenced by other data and cannot be changed." };
    if (e?.code === "23514") return { ok: false, error: "One of the values is not allowed." };
    console.error("[action error]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/** FormData → plain object (empty strings become undefined; repeated keys become arrays) */
export function formObject(fd: FormData) {
  const out: Record<string, any> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    const val = typeof v === "string" ? (v.trim() === "" ? undefined : v.trim()) : v;
    if (k.endsWith("[]")) (out[k.slice(0, -2)] ??= []).push(val);
    else out[k] = val;
  }
  return out;
}
