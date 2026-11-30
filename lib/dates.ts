import { todayIn } from "./utils";

export const PRESETS = [
  ["today", "Today"], ["yesterday", "Yesterday"], ["past6", "Past 6 Days"], ["this_month", "This Month"],
  ["last_month", "Last Month"], ["this_year", "This Year"], ["all", "All Time"], ["custom", "Custom Range"],
] as const;
export type Range = { preset: string; label: string; from: string | null; to: string; prevFrom: string | null; prevTo: string | null; days: number };

const add = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function resolveRange(sp: Record<string, string | string[] | undefined>, tz: string, fallback = "this_month"): Range {
  const preset = (typeof sp.range === "string" ? sp.range : fallback) as string;
  const today = todayIn(tz);
  let from: string | null, to = today;
  switch (preset) {
    case "today": from = today; break;
    case "yesterday": from = to = add(today, -1); break;
    case "past6": from = add(today, -5); break;
    case "this_month": from = today.slice(0, 8) + "01"; break;
    case "last_month": { const f = add(today.slice(0, 8) + "01", -1); from = f.slice(0, 8) + "01"; to = f; break; }
    case "this_year": from = today.slice(0, 4) + "-01-01"; break;
    case "custom": {
      const f = typeof sp.from === "string" && ISO.test(sp.from) ? sp.from : add(today, -29);
      const t = typeof sp.to === "string" && ISO.test(sp.to) ? sp.to : today;
      [from, to] = f <= t ? [f, t] : [t, f]; break;
    }
    case "all": from = null; break;
    default: return resolveRange({ ...sp, range: fallback }, tz, fallback);
  }
  const days = from ? diffDays(from, to) : 0;
  const label = PRESETS.find((p) => p[0] === preset)?.[1] ?? "";
  return { preset, label: preset === "custom" ? `${from} → ${to}` : label, from, to, days,
    prevFrom: from ? add(from, -days) : null, prevTo: from ? add(from, -1) : null };
}
export const addDays = add;
/** daily buckets when the range is short, monthly otherwise */
export const bucketFor = (r: Range) => (r.from && r.days <= 62 ? "day" : "month");
