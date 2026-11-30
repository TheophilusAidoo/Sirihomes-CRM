import { fmtDate, fmtMoney, fmtNum, fmtDuration } from "./utils";
import type { ColType } from "./reports";
export function cellText(v: any, type: ColType | undefined, tz: string, cur: string): string {
  if (v == null || v === "") return "";
  switch (type) {
    case "date": return fmtDate(v instanceof Date ? v : String(v).length === 10 ? String(v) : new Date(v), tz);
    case "datetime": return fmtDate(v, tz, true);
    case "money": return fmtMoney(v, cur);
    case "num": return fmtNum(v);
    case "pct": return `${v}%`;
    case "duration": return fmtDuration(Number(v));
    default: return v instanceof Date ? fmtDate(v, tz, true) : String(v);
  }
}
