export type SP = Record<string, string | string[] | undefined>;
export function qs(sp: SP, over: Record<string, string | number | null | undefined> = {}) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v !== "") u.set(k, v);
  for (const [k, v] of Object.entries(over)) { if (v == null || v === "") u.delete(k); else u.set(k, String(v)); }
  const s = u.toString();
  return s ? `?${s}` : "";
}
export const str = (sp: SP, k: string) => (typeof sp[k] === "string" && sp[k] !== "" ? (sp[k] as string) : undefined);
export function paging(sp: SP, size = 20) {
  const page = Math.max(1, Number(str(sp, "page") ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(5, Number(str(sp, "size") ?? size) || size));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
