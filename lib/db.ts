import "server-only";
import mysql, { type Pool, type PoolConnection } from "mysql2/promise";
import { cache } from "react";
import { leadScope } from "./permissions";
import { makeSql, poolOptions, tzOffset, type Sql } from "./sql";
import type { SessionUser } from "./auth";

export type Tx = Sql;

/* One pool per company time-zone offset: MySQL session time_zone and mysql2's
   Date conversion both use it, so "today", date buckets and overdue checks are local. */
type State = { pool: Pool; offset: string; checked: number };
const g = globalThis as unknown as { __db?: State; __dbInit?: Promise<State> };

async function readTimezone(): Promise<string> {
  if (process.env.APP_TIMEZONE) return process.env.APP_TIMEZONE;
  const c = await mysql.createConnection({ uri: process.env.DATABASE_URL! });
  try {
    const [rows]: any = await c.query("select json_unquote(json_extract(value, '$.timezone')) tz from system_settings where `key` = 'preferences'");
    return rows[0]?.tz || "UTC";
  } catch { return "UTC"; } finally { await c.end(); }
}
function createPool(offset: string) {
  const pool = mysql.createPool(poolOptions(process.env.DATABASE_URL!, offset));
  pool.on("connection", (c: any) => {
    c.query(`SET time_zone = '${offset}', SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'`);
    c.query("DELETE FROM app_session WHERE conn_id = CONNECTION_ID()"); // stale row from a reused connection id
  });
  return pool;
}
async function getPool(): Promise<Pool> {
  const s = g.__db;
  if (s && Date.now() - s.checked < 3_600_000) return s.pool;
  g.__dbInit ??= (async () => {
    const offset = tzOffset(await readTimezone());
    if (s && s.offset === offset) { s.checked = Date.now(); return s; }
    const next = { pool: createPool(offset), offset, checked: Date.now() };
    g.__db = next;
    if (s) setTimeout(() => s.pool.end().catch(() => {}), 30_000);
    return next;
  })().finally(() => { g.__dbInit = undefined; });
  return (await g.__dbInit).pool;
}
/** Call after the company time zone changes */
export function resetPool() { if (g.__db) g.__db.checked = 0; }

// Unregister the connection after every transaction so pooled connections never keep a scope
const clear = async (c: PoolConnection) => { await c.query("DELETE FROM app_session WHERE conn_id = CONNECTION_ID()"); };
const register = (emp: string | null, scope: string) => async (c: PoolConnection) => {
  await c.query("REPLACE INTO app_session (conn_id, emp, scope) VALUES (CONNECTION_ID(), ?, ?)", [emp, scope]);
};
export const sql = makeSql(getPool);

/** Per-request cached settings */
export const getSettings = cache(async () => {
  const rows = await sql`select \`key\`, value from system_settings`;
  const out: Record<string, any> = {};
  for (const r of rows) out[r.key] = typeof r.value === "string" ? JSON.parse(r.value) : r.value;
  return out as {
    company: { name: string; product: string; email: string; phone: string; address: string; website: string; logo_url: string; logo_only?: boolean; currency: string };
    preferences: { timezone: string; page_size: number; default_country: string };
    attendance: { work_start: string; work_end: string; grace_minutes: number; half_day_hours: number; weekend_days: number[] };
    notifications: { assignment: boolean; followup_due: boolean; followup_overdue: boolean; meeting_reminder_minutes: number; missed_after_hours: number };
    assignment: { auto_assign_new: boolean; method: "round_robin" | "equal" | "availability"; rr_pointer: string | null };
    [k: string]: any;
  };
});

/**
 * Run queries as the signed-in user inside a transaction. Registers the connection's
 * employee + lead scope in app_session, which the scoped views (leads, call_logs, follow_ups, meetings, …) use to filter rows.
 */
export async function db<T>(user: SessionUser, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return makeSql(getPool, undefined, register(user.employeeId, leadScope(user.permissions)), clear).begin(fn);
}

/** System context (cron jobs / reminders / webhooks). Full lead scope. */
export async function dbSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return makeSql(getPool, undefined, register(null, "all"), clear).begin(fn);
}
