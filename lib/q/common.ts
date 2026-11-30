import "server-only";
import type { Tx } from "../db";
import type { Range } from "../dates";
import { addDays } from "../dates";

/** `and <col> within range` fragment (col is a trusted constant). Session time_zone = company zone. */
export const within = (tx: Tx, col: string, r: { from: string | null; to: string } | Range) =>
  r.from ? tx`and ${tx.unsafe(col)} >= ${r.from} and ${tx.unsafe(col)} < date_add(${r.to}, interval 1 day)` : tx`and ${tx.unsafe(col)} < date_add(${r.to}, interval 1 day)`;

export const prevRange = (r: Range) => (r.prevFrom ? { from: r.prevFrom, to: r.prevTo! } : null);
export const delta = (cur: number, prev: number | null | undefined) => (prev == null ? null : prev === 0 ? (cur ? 100 : 0) : Math.round(((cur - prev) / prev) * 100));

/** Bucket key of a date/timestamp column: 'YYYY-MM-DD' (day) or 'YYYY-MM-01' (month) */
export const trunc = (tx: Tx, unit: "day" | "month", col: string) => tx.unsafe(`date_format(${col}, '${unit === "day" ? "%Y-%m-%d" : "%Y-%m-01"}')`);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayLabel = (d: string) => `${d.slice(8, 10)} ${MON[Number(d.slice(5, 7)) - 1]}`;
export const monthLabel = (d: string) => `${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(2, 4)}`;
export const addMonths = (d: string, n: number) => { const [y, m] = d.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 10); };

/** Inclusive list of dates (YYYY-MM-DD) */
export function dateList(from: string, to: string) { const out: string[] = []; for (let d = from; d <= to && out.length < 4000; d = addDays(d, 1)) out.push(d); return out; }
export function monthList(fromMonth: string, toMonth: string) { const out: string[] = []; for (let d = fromMonth.slice(0, 8) + "01"; d <= toMonth && out.length < 600; d = addMonths(d, 1)) out.push(d); return out; }

/** Time-series buckets for a chart (generated in JS — portable across MySQL/MariaDB) */
export async function buckets(tx: Tx, r: Range, unit: "day" | "month") {
  let start = r.from;
  if (!start) {
    const [m] = await tx`select date_format(coalesce(min(created_at), now()), '%Y-%m-%d') d from leads where deleted_at is null`;
    start = m.d as string;
  }
  return unit === "day" ? dateList(start, r.to).map((d) => ({ d, label: dayLabel(d) })) : monthList(start, r.to).map((d) => ({ d, label: monthLabel(d) }));
}

/** Derived table of dates: (select ? as d union all select ? ...) */
export function dateTable(tx: Tx, dates: string[]) {
  return dates.slice(1).reduce((acc, d) => tx`${acc} union all select ${d}`, tx`select ${dates[0]} as d`);
}
