import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

export const normalizePhone = (p: string) => p.replace(/\D/g, "").replace(/^00/, "");
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("");

export function fmtDate(d: Date | string | null | undefined, tz: string, withTime = false) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? d + "T12:00:00Z" : d) : d;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: typeof d === "string" && d.length === 10 ? "UTC" : tz, day: "2-digit", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: true } : {}),
  }).format(date);
}
export function fmtTime(d: Date | string | null | undefined, tz: string) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(d));
}
export function fmtRelative(d: Date | string | null | undefined) {
  if (!d) return "—";
  const diff = new Date(d).getTime() - Date.now();
  const abs = Math.abs(diff), m = 60000, h = 60 * m, day = 24 * h;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < h) return rtf.format(Math.round(diff / m), "minute");
  if (abs < day) return rtf.format(Math.round(diff / h), "hour");
  if (abs < 30 * day) return rtf.format(Math.round(diff / day), "day");
  return rtf.format(Math.round(diff / (30 * day)), "month");
}
export const fmtNum = (n: number | string | bigint | null | undefined) => (n == null ? "0" : Number(n).toLocaleString("en-US"));
export function fmtMoney(n: number | string | null | undefined, currency = "AED", compact = false) {
  const v = Number(n ?? 0);
  if (compact) {
    // deterministic (identical on server and browser — Intl compact output varies between ICU builds)
    const a = Math.abs(v);
    const [d, suf] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
    const num = (v / d).toFixed(d === 1 ? 0 : 1).replace(/\.0$/, "");
    return `${currency} ${num}${suf}`;
  }
  return `${currency} ${Math.round(v).toLocaleString("en-US")}`;
}
export const fmtDuration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

/** Date (YYYY-MM-DD) as seen in the given time zone */
export function todayIn(tz: string, offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** datetime-local value (YYYY-MM-DDTHH:mm) in tz for a Date */
export function toLocalInput(d: Date | string | null | undefined, tz: string) {
  if (!d) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
